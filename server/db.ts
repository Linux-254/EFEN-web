import { asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { InsertProject, InsertSubmission, InsertUser, Project, Submission, User, projects, siteSettings, submissions, users } from "../drizzle/schema";
import { AboutContent, ContactSettings, defaultAboutContent, defaultContactSettings, defaultFaqs, defaultSocialLinks, FaqItem, SocialLink } from "../shared/siteContent";
import { previewProjects } from "./content";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;
let _dbFailedAt: number | null = null;
let _lastDbError: string | null = null;
const DB_RETRY_COOLDOWN_MS = 10_000;
let schemaPromise: Promise<void> | null = null;
let projectSeedPromise: Promise<void> | null = null;

export type StorageMode = "database" | "memory" | "error";
export type StorageStatus = { mode: StorageMode; configured: boolean; error: string | null };

function getConfiguredDbUrl() {
  return (ENV.databaseUrl || process.env.DATABASE_URL || "").trim();
}

export function getStorageStatus(): StorageStatus {
  const configured = Boolean(getConfiguredDbUrl());
  if (!configured) return { mode: "memory", configured: false, error: null };
  if (_db) return { mode: "database", configured: true, error: null };
  if (_lastDbError) return { mode: "error", configured: true, error: _lastDbError };
  return { mode: "database", configured: true, error: null };
}

function isConnectionError(error: unknown): boolean {
  const err = error as { code?: string; message?: string; cause?: { code?: string; message?: string; errors?: Array<{ code?: string; message?: string }> } };
  const code = String(err?.cause?.code || err?.cause?.errors?.[0]?.code || err?.code || "").toUpperCase();
  const msg = String(err?.cause?.message || err?.cause?.errors?.[0]?.message || err?.message || "").toLowerCase();
  return (
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EHOSTUNREACH", "57P01", "57P03", "08000", "08003", "08006", "CONNECT_TIMEOUT", "CONNECTION_CLOSED", "CONNECTION_ENDED"].includes(code) ||
    msg.includes("connection") ||
    msg.includes("timeout") ||
    msg.includes("terminated") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound")
  );
}

function resetDbOnConnectionFailure(error: unknown) {
  if (isConnectionError(error)) {
    const clean = unwrapDbError(error).message;
    _lastDbError = clean;
    _db = null;
    _dbFailedAt = Date.now();
    schemaPromise = null;
  }
}

function assertWritableOrMemory(db: ReturnType<typeof drizzle> | null): asserts db is ReturnType<typeof drizzle> {
  if (!db && getConfiguredDbUrl()) {
    throw new Error(
      _lastDbError
        ? `Database is unreachable right now (${_lastDbError}). Changes were not saved to avoid losing your data.`
        : "Database is unreachable right now. Changes were not saved to avoid losing your data."
    );
  }
}

// In-memory fallback stores when DATABASE_URL is unavailable or unreachable
const memoryUsers = new Map<string, User>();
let memoryUserId = 1;
const memoryProjects: Project[] = previewProjects.map((p) => ({ ...p }));
let memoryProjectId = memoryProjects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
let memorySettings: EditableSiteSettings | null = null;
const memorySubmissions: Submission[] = [];
let memorySubmissionId = 1;

async function ensureSchema(client: ReturnType<typeof postgres>) {
  if (schemaPromise) return schemaPromise;
  schemaPromise = (async () => {
    await client.unsafe(`
      DO $$ BEGIN CREATE TYPE "user_role" AS ENUM ('user', 'admin'); EXCEPTION WHEN duplicate_object THEN null; END $$;
      DO $$ BEGIN CREATE TYPE "project_status" AS ENUM ('draft', 'published'); EXCEPTION WHEN duplicate_object THEN null; END $$;
      DO $$ BEGIN CREATE TYPE "submission_type" AS ENUM ('contact', 'opportunity'); EXCEPTION WHEN duplicate_object THEN null; END $$;
      DO $$ BEGIN CREATE TYPE "submission_status" AS ENUM ('new', 'read', 'archived'); EXCEPTION WHEN duplicate_object THEN null; END $$;

      CREATE TABLE IF NOT EXISTS "users" (
        "id" serial PRIMARY KEY NOT NULL,
        "openId" varchar(64) NOT NULL UNIQUE,
        "name" text,
        "email" varchar(320),
        "loginMethod" varchar(64),
        "role" "user_role" DEFAULT 'user' NOT NULL,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
        "lastSignedIn" timestamp with time zone DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "projects" (
        "id" serial PRIMARY KEY NOT NULL,
        "slug" varchar(160) NOT NULL UNIQUE,
        "title" varchar(180) NOT NULL,
        "summary" text NOT NULL,
        "detail" text NOT NULL,
        "category" varchar(100) NOT NULL,
        "status" "project_status" DEFAULT 'published' NOT NULL,
        "imageUrl" text,
        "imageUrls" text,
        "imageMeta" text,
        "publishedAt" timestamp with time zone DEFAULT now() NOT NULL,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL
      );

      DO $$ BEGIN
        ALTER TABLE "projects" ALTER COLUMN "imageUrl" TYPE text;
      EXCEPTION WHEN undefined_table OR undefined_column THEN null;
      END $$;
      ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "imageUrls" text;
      ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "imageMeta" text;

      CREATE TABLE IF NOT EXISTS "siteSettings" (
        "id" serial PRIMARY KEY NOT NULL,
        "faqs" text NOT NULL,
        "socialLinks" text NOT NULL,
        "contact" text NOT NULL,
        "about" text DEFAULT '{}' NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL
      );
      ALTER TABLE "siteSettings" ADD COLUMN IF NOT EXISTS "about" text DEFAULT '{}' NOT NULL;
      ALTER TABLE "siteSettings" ADD COLUMN IF NOT EXISTS "updatedAt" timestamp with time zone DEFAULT now() NOT NULL;

      CREATE TABLE IF NOT EXISTS "submissions" (
        "id" serial PRIMARY KEY NOT NULL,
        "type" "submission_type" NOT NULL,
        "pathway" varchar(40) DEFAULT 'opportunity' NOT NULL,
        "name" varchar(180) NOT NULL,
        "email" varchar(320) NOT NULL,
        "phone" varchar(80),
        "organization" varchar(180),
        "message" text NOT NULL,
        "status" "submission_status" DEFAULT 'new' NOT NULL,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL
      );
      ALTER TABLE "submissions" ADD COLUMN IF NOT EXISTS "pathway" varchar(40) DEFAULT 'opportunity' NOT NULL;
    `);
  })().catch((error) => {
    schemaPromise = null;
    console.warn("[Database] Could not ensure schema:", error);
    throw error;
  });
  return schemaPromise;
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  const dbUrl = getConfiguredDbUrl();
  const retryAllowed = !_dbFailedAt || Date.now() - _dbFailedAt > DB_RETRY_COOLDOWN_MS;
  if (!_db && retryAllowed && dbUrl) {
    try {
      const isLocal = dbUrl.includes("localhost") || dbUrl.includes("127.0.0.1");
      const client = postgres(dbUrl, {
        max: 3,
        idle_timeout: 20,
        prepare: false,
        connect_timeout: 12,
        ssl: isLocal ? false : { rejectUnauthorized: false },
      });
      await ensureSchema(client);
      _db = drizzle(client);
      _dbFailedAt = null;
      _lastDbError = null;
    } catch (error) {
      _lastDbError = unwrapDbError(error).message;
      console.warn("[Database] Failed to connect:", _lastDbError);
      _dbFailedAt = Date.now();
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    const now = new Date();
    const existing = memoryUsers.get(user.openId);
    if (existing) {
      memoryUsers.set(user.openId, {
        ...existing,
        name: user.name !== undefined ? user.name ?? null : existing.name,
        email: user.email !== undefined ? user.email ?? null : existing.email,
        loginMethod: user.loginMethod !== undefined ? user.loginMethod ?? null : existing.loginMethod,
        role: user.role ?? existing.role,
        lastSignedIn: user.lastSignedIn ?? now,
        updatedAt: now,
      });
    } else {
      memoryUsers.set(user.openId, {
        id: memoryUserId++,
        openId: user.openId,
        name: user.name ?? null,
        email: user.email ?? null,
        loginMethod: user.loginMethod ?? null,
        role: user.role ?? (user.openId === ENV.ownerOpenId ? "admin" : "user"),
        createdAt: now,
        updatedAt: now,
        lastSignedIn: user.lastSignedIn ?? now,
      });
    }
    return;
  }

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onConflictDoUpdate({ target: users.openId, set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    return memoryUsers.get(openId);
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function listProjects(status?: "draft" | "published") {
  const db = await getDb();
  if (!db) {
    if (getConfiguredDbUrl()) {
      return [];
    }
    const items = status ? memoryProjects.filter((p) => p.status === status) : memoryProjects;
    return [...items].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  }
  try {
    await ensurePreviewProjects(db);
    const query = db.select().from(projects).orderBy(desc(projects.publishedAt));
    return await (status ? query.where(eq(projects.status, status)) : query);
  } catch (error) {
    resetDbOnConnectionFailure(error);
    console.warn("[Database] listProjects failed:", error);
    return [];
  }
}

async function ensurePreviewProjects(db: ReturnType<typeof drizzle>) {
  if (projectSeedPromise) return projectSeedPromise;
  projectSeedPromise = (async () => {
    const existing = await db.select({ id: projects.id }).from(projects).limit(1);
    if (existing.length) return;
    await db.insert(projects).values(previewProjects.map(({ id: _id, ...project }) => project));
  })().catch((error) => {
    projectSeedPromise = null;
    console.warn("[Database] Could not seed EFEN projects:", error);
  });
  return projectSeedPromise;
}

function unwrapDbError(error: unknown): Error {
  const err = error as {
    cause?: {
      message?: string;
      code?: string;
      errors?: Array<{ message?: string; code?: string }>;
    };
    message?: string;
  };
  const nested = err?.cause?.errors?.[0];
  const causeMsg = err?.cause?.message || nested?.message || "";
  const code = err?.cause?.code || nested?.code || "";
  if (causeMsg || code) {
    return new Error(`Database connection/query error: ${causeMsg || "connection failed"}${code ? ` (${code})` : ""}`);
  }
  return new Error(err?.message || "Database error");
}

export async function createProject(input: InsertProject) {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const now = new Date();
    const project: Project = {
      id: memoryProjectId++,
      slug: input.slug,
      title: input.title,
      summary: input.summary,
      detail: input.detail,
      category: input.category,
      status: input.status ?? "published",
      imageUrl: input.imageUrl ?? null,
      imageUrls: input.imageUrls ?? null,
      imageMeta: input.imageMeta ?? null,
      publishedAt: input.publishedAt ?? now,
      createdAt: now,
      updatedAt: now,
    };
    memoryProjects.unshift(project);
    return project;
  }
  try {
    const result = await db.insert(projects).values(input).returning({ id: projects.id });
    const id = result[0].id;
    const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0];
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

export async function updateProject(id: number, input: Partial<InsertProject>) {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const index = memoryProjects.findIndex((p) => p.id === id);
    if (index === -1) return undefined;
    const updated: Project = { ...memoryProjects[index], ...input, updatedAt: new Date() };
    memoryProjects[index] = updated;
    return updated;
  }
  try {
    await db.update(projects).set(input).where(eq(projects.id, id));
    const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0];
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

export async function deleteProject(id: number) {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const index = memoryProjects.findIndex((p) => p.id === id);
    if (index !== -1) memoryProjects.splice(index, 1);
    return { success: true as const };
  }
  try {
    await db.delete(projects).where(eq(projects.id, id));
    return { success: true as const };
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

export type EditableSiteSettings = { faqs: FaqItem[]; socialLinks: SocialLink[]; contact: ContactSettings; about: AboutContent };

function normalizeProfessionalEmails(value: Partial<ContactSettings>["professionalEmails"]): ContactSettings["professionalEmails"] {
  const defaults = defaultContactSettings.professionalEmails;
  const stored = Array.isArray(value) ? value : [];
  return defaults.map((fallback) => {
    const match = stored.find((item) => item?.role === fallback.role);
    return { role: fallback.role, email: typeof match?.email === "string" ? match.email : fallback.email };
  });
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function normalizeStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return [...fallback];
  return value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean);
}

function hydrateSiteSettings(row: typeof siteSettings.$inferSelect): EditableSiteSettings {
  const storedFaqs = parseJson<unknown>(row.faqs, defaultFaqs);
  const storedSocials = parseJson<unknown>(row.socialLinks, defaultSocialLinks);
  const storedContact = parseJson<Partial<ContactSettings>>(row.contact, {});
  const storedAbout = parseJson<Partial<AboutContent>>(row.about ?? "{}", {});

  return {
    faqs: Array.isArray(storedFaqs)
      ? storedFaqs.filter((item): item is FaqItem => Boolean(item && typeof item.question === "string" && typeof item.answer === "string"))
      : defaultFaqs,
    socialLinks: Array.isArray(storedSocials)
      ? storedSocials.filter((item): item is SocialLink => Boolean(item && typeof item.platform === "string" && typeof item.url === "string"))
      : defaultSocialLinks,
    contact: {
      ...defaultContactSettings,
      ...storedContact,
      professionalEmails: normalizeProfessionalEmails(storedContact.professionalEmails),
    },
    about: {
      ...defaultAboutContent,
      ...storedAbout,
      coreValues: normalizeStringArray(storedAbout.coreValues, defaultAboutContent.coreValues ?? []),
      focusAreas: normalizeStringArray(storedAbout.focusAreas, defaultAboutContent.focusAreas ?? []),
    },
  };
}

export async function getSiteSettings(): Promise<EditableSiteSettings> {
  const defaults = { faqs: defaultFaqs, socialLinks: defaultSocialLinks, contact: defaultContactSettings, about: defaultAboutContent };
  const db = await getDb();
  if (!db) {
    if (getConfiguredDbUrl()) return defaults;
    return memorySettings ?? defaults;
  }
  try {
    const row = (await db.select().from(siteSettings).limit(1))[0];
    if (!row) return defaults;
    return hydrateSiteSettings(row);
  } catch (error) {
    resetDbOnConnectionFailure(error);
    console.warn("[Database] getSiteSettings failed:", error);
    return defaults;
  }
}

export async function saveSiteSettings(input: EditableSiteSettings): Promise<EditableSiteSettings> {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const normalized: EditableSiteSettings = {
      faqs: input.faqs,
      socialLinks: input.socialLinks,
      contact: {
        ...defaultContactSettings,
        ...input.contact,
        professionalEmails: normalizeProfessionalEmails(input.contact.professionalEmails),
      },
      about: {
        ...defaultAboutContent,
        ...input.about,
        coreValues: normalizeStringArray(input.about.coreValues, []),
        focusAreas: normalizeStringArray(input.about.focusAreas, []),
      },
    };
    memorySettings = normalized;
    return normalized;
  }
  try {
    const values = {
      faqs: JSON.stringify(input.faqs),
      socialLinks: JSON.stringify(input.socialLinks),
      contact: JSON.stringify(input.contact),
      about: JSON.stringify(input.about),
      updatedAt: new Date(),
    };
    const existing = (await db.select({ id: siteSettings.id }).from(siteSettings).limit(1))[0];
    if (existing) await db.update(siteSettings).set(values).where(eq(siteSettings.id, existing.id));
    else await db.insert(siteSettings).values(values);

    const savedRow = (await db.select().from(siteSettings).limit(1))[0];
    return savedRow ? hydrateSiteSettings(savedRow) : input;
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

export async function createSubmission(input: InsertSubmission) {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const submission: Submission = {
      id: memorySubmissionId++,
      type: input.type,
      pathway: input.pathway ?? "opportunity",
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      organization: input.organization ?? null,
      message: input.message,
      status: input.status ?? "new",
      createdAt: new Date(),
    };
    memorySubmissions.unshift(submission);
    return submission;
  }
  try {
    const result = await db.insert(submissions).values(input).returning({ id: submissions.id });
    const id = result[0].id;
    return (await db.select().from(submissions).where(eq(submissions.id, id)).limit(1))[0];
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

export async function listSubmissions() {
  const db = await getDb();
  if (!db) {
    if (getConfiguredDbUrl()) return [];
    return [...memorySubmissions];
  }
  try {
    return await db.select().from(submissions).orderBy(desc(submissions.createdAt));
  } catch (error) {
    resetDbOnConnectionFailure(error);
    console.warn("[Database] listSubmissions failed:", error);
    return [];
  }
}

export async function updateSubmissionStatus(id: number, status: "new" | "read" | "archived") {
  const db = await getDb();
  if (!db) {
    assertWritableOrMemory(db);
    const item = memorySubmissions.find((s) => s.id === id);
    if (!item) return undefined;
    item.status = status;
    return item;
  }
  try {
    await db.update(submissions).set({ status }).where(eq(submissions.id, id));
    return (await db.select().from(submissions).where(eq(submissions.id, id)).limit(1))[0];
  } catch (error) {
    resetDbOnConnectionFailure(error);
    throw unwrapDbError(error);
  }
}

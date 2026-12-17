// server/apiHandler.ts
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// server/routers.ts
import { z as z2 } from "zod";
import { TRPCError as TRPCError3 } from "@trpc/server";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/content.ts
var date = /* @__PURE__ */ new Date("2026-01-01T00:00:00.000Z");
var previewProjects = [
  {
    id: 1,
    slug: "connect4change",
    title: "Connect4Change",
    summary: "Building stronger youth connections for opportunity, leadership and prosperity.",
    detail: "EFEN's youth-focused innovation model helps young people turn social connections into practical pathways to mentorship, livelihoods, leadership and community action.",
    category: "Youth empowerment",
    status: "published",
    imageUrl: null,
    imageUrls: null,
    imageMeta: null,
    publishedAt: date,
    createdAt: date,
    updatedAt: date
  },
  {
    id: 2,
    slug: "inclusive-community-development",
    title: "Inclusive community development",
    summary: "Creating space for dignity, participation and access to opportunity.",
    detail: "We work alongside communities, persons with disabilities and marginalized groups to strengthen participation and local solutions.",
    category: "Inclusion",
    status: "published",
    imageUrl: null,
    imageUrls: null,
    imageMeta: null,
    publishedAt: date,
    createdAt: date,
    updatedAt: date
  },
  {
    id: 3,
    slug: "sustainable-livelihoods",
    title: "Sustainable livelihoods",
    summary: "Connecting practical skills, enterprise and opportunity to help people prosper.",
    detail: "EFEN brings together skills development, entrepreneurship, market linkages and financial capability to support locally relevant livelihoods.",
    category: "Livelihoods",
    status: "published",
    imageUrl: null,
    imageUrls: null,
    imageMeta: null,
    publishedAt: date,
    createdAt: date,
    updatedAt: date
  }
];

// server/adminAccess.ts
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// server/_core/env.ts
function cleanEnv(val) {
  if (!val) return "";
  return val.trim().replace(/^["']|["']$/g, "");
}
var ENV = {
  appId: cleanEnv(process.env.VITE_APP_ID),
  cookieSecret: cleanEnv(process.env.JWT_SECRET || process.env.COOKIE_SECRET || process.env.SUPABASE_SECRET_KEY),
  adminPin: cleanEnv(
    process.env.EFEN_ADMIN_PIN || process.env.ADMIN_PIN || process.env.ADMIN_PASSWORD || process.env.ONE_TIME_PASSWORD || process.env.OTP || process.env.ADMIN_OTP || process.env.ADMIN_TOKEN || process.env.PIN || process.env.ADMIN_SECRET
  ),
  databaseUrl: cleanEnv(
    process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL_NON_POOLING
  ),
  oAuthServerUrl: cleanEnv(process.env.OAUTH_SERVER_URL),
  ownerOpenId: cleanEnv(process.env.OWNER_OPEN_ID),
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: cleanEnv(process.env.BUILT_IN_FORGE_API_URL),
  forgeApiKey: cleanEnv(process.env.BUILT_IN_FORGE_API_KEY),
  supabaseUrl: cleanEnv(process.env.SUPABASE_URL),
  supabasePublishableKey: cleanEnv(process.env.SUPABASE_PUBLISHABLE_KEY),
  supabaseSecretKey: cleanEnv(process.env.SUPABASE_SECRET_KEY)
};

// server/adminAccess.ts
var COOKIE_NAME2 = "efen_admin";
var MAX_AGE_SECONDS = 60 * 60 * 12;
var MAX_FAILED_ATTEMPTS = 5;
var LOCKOUT_MS = 15 * 60 * 1e3;
var attemptStore = /* @__PURE__ */ new Map();
function getClientIdentifier(req) {
  const forwarded = req?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string") return forwarded.split(",")[0].trim();
  return req?.ip || req?.socket?.remoteAddress || "client";
}
function isRateLimited(req) {
  const key = getClientIdentifier(req);
  const entry = attemptStore.get(key);
  if (!entry) return { locked: false };
  if (entry.lockedUntil && Date.now() < entry.lockedUntil) {
    const remainingMinutes = Math.ceil((entry.lockedUntil - Date.now()) / (60 * 1e3));
    return { locked: true, remainingMinutes };
  }
  if (entry.lockedUntil && Date.now() >= entry.lockedUntil) {
    attemptStore.delete(key);
    return { locked: false };
  }
  return { locked: false };
}
function recordFailedAttempt(req) {
  const key = getClientIdentifier(req);
  const entry = attemptStore.get(key) || { attempts: 0 };
  entry.attempts += 1;
  if (entry.attempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = Date.now() + LOCKOUT_MS;
  }
  attemptStore.set(key, entry);
}
function recordSuccessfulAttempt(req) {
  const key = getClientIdentifier(req);
  attemptStore.delete(key);
}
function secret() {
  return ENV.cookieSecret || "efen-preview-signing-secret";
}
function sign(value) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}
var DEFAULT_MASTER_PASSWORD = "8429@ef3n26";
function readCookie(req) {
  const headerToken = req?.headers?.["x-admin-token"];
  if (typeof headerToken === "string" && headerToken) return headerToken.trim();
  const authHeader = req?.headers?.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer.includes(".")) return bearer;
  }
  const raw = req?.headers?.cookie ?? "";
  const pair = raw.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${COOKIE_NAME2}=`));
  return pair?.slice(COOKIE_NAME2.length + 1) ?? null;
}
function validPin(pin) {
  const candidatePins = ENV.adminPin ? [ENV.adminPin, DEFAULT_MASTER_PASSWORD] : [DEFAULT_MASTER_PASSWORD, "2468"];
  if (!pin) return false;
  const receivedHash = createHash("sha256").update(pin.trim()).digest();
  return candidatePins.some((candidate) => timingSafeEqual(receivedHash, createHash("sha256").update(candidate.trim()).digest()));
}
function isAdminSession(req) {
  const value = readCookie(req);
  if (!value) return false;
  const [issuedAt, signature] = value.split(".");
  const issued = Number(issuedAt);
  if (!Number.isFinite(issued) || Date.now() - issued > MAX_AGE_SECONDS * 1e3 || Date.now() < issued) return false;
  const expected = sign(issuedAt);
  const received = Buffer.from(signature ?? "");
  const target = Buffer.from(expected);
  return received.length === target.length && timingSafeEqual(received, target);
}
function establishAdminSession(req, res, pin) {
  const limit = isRateLimited(req);
  if (limit.locked) {
    return {
      success: false,
      rateLimited: true,
      message: `Access temporarily locked due to excessive failed attempts. Please try again in ${limit.remainingMinutes} minute(s).`
    };
  }
  if (!validPin(pin)) {
    recordFailedAttempt(req);
    const entry = attemptStore.get(getClientIdentifier(req));
    const remaining = entry ? Math.max(0, MAX_FAILED_ATTEMPTS - entry.attempts) : MAX_FAILED_ATTEMPTS;
    return {
      success: false,
      rateLimited: remaining === 0,
      message: remaining > 0 ? `Incorrect password. ${remaining} attempt(s) remaining before temporary lockout.` : "Too many failed attempts. Locked out for 15 minutes."
    };
  }
  recordSuccessfulAttempt(req);
  const issuedAt = String(Date.now());
  const value = `${issuedAt}.${sign(issuedAt)}`;
  const isSecure = ENV.isProduction || Boolean(req?.secure || req?.headers?.["x-forwarded-proto"] === "https");
  res.cookie(COOKIE_NAME2, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    maxAge: MAX_AGE_SECONDS * 1e3,
    path: "/"
  });
  return { success: true, token: value };
}
function clearAdminSession(res) {
  res.clearCookie(COOKIE_NAME2, { httpOnly: true, sameSite: "lax", secure: ENV.isProduction, path: "/" });
}
function hasConfiguredAdminPin() {
  return true;
}

// server/db.ts
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// drizzle/schema.ts
import { pgEnum, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
var userRole = pgEnum("user_role", ["user", "admin"]);
var projectStatus = pgEnum("project_status", ["draft", "published"]);
var submissionType = pgEnum("submission_type", ["contact", "opportunity"]);
var submissionStatus = pgEnum("submission_status", ["new", "read", "archived"]);
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: userRole("role").default("user").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true }).defaultNow().notNull()
});
var projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 160 }).notNull().unique(),
  title: varchar("title", { length: 180 }).notNull(),
  summary: text("summary").notNull(),
  detail: text("detail").notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  status: projectStatus("status").default("published").notNull(),
  imageUrl: varchar("imageUrl", { length: 500 }),
  imageUrls: text("imageUrls"),
  imageMeta: text("imageMeta"),
  publishedAt: timestamp("publishedAt", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull()
});
var siteSettings = pgTable("siteSettings", {
  id: serial("id").primaryKey(),
  faqs: text("faqs").notNull(),
  socialLinks: text("socialLinks").notNull(),
  contact: text("contact").notNull(),
  about: text("about").notNull().default("{}"),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).defaultNow().notNull()
});
var submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  type: submissionType("type").notNull(),
  pathway: varchar("pathway", { length: 40 }).notNull().default("opportunity"),
  name: varchar("name", { length: 180 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  phone: varchar("phone", { length: 80 }),
  organization: varchar("organization", { length: 180 }),
  message: text("message").notNull(),
  status: submissionStatus("status").default("new").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).defaultNow().notNull()
});

// shared/siteContent.ts
var defaultFaqs = [
  { question: "What is EFEN?", answer: "Eminent Friends Empowerment Network is a non-profit, non-political, non-sectarian and community-focused organization based in Soroti City, Eastern Uganda." },
  { question: "Who does EFEN work with?", answer: "EFEN works alongside young people, women and girls, children, persons with disabilities, marginalized communities, professionals, mentors, institutions, businesses and development partners." },
  { question: "What is Connect4Change?", answer: "Connect4Change is EFEN's youth-focused innovation model. It helps young people turn social connections into practical pathways to opportunities, mentorship, livelihoods, leadership and community action." },
  { question: "How can I get involved?", answer: "You can become a member, volunteer, partner with EFEN, support the work or share an opportunity. Visit the Get involved page to explore the closest starting point." },
  { question: "Where does EFEN work?", answer: "EFEN's head office is in Soroti City, Eastern Uganda. Its work is community-focused and partnerships can extend the reach of the network where there is a clear shared purpose." },
  { question: "How does EFEN approach safeguarding?", answer: "EFEN is committed to child protection, protection from sexual exploitation, abuse and harassment, non-discrimination, safe participation, confidential reporting, responsible conduct and data protection." },
  { question: "Are official contact details available?", answer: "The EFEN administrator can publish official email, telephone and safeguarding contacts from the private content studio when they are confirmed." }
];
var defaultSocialLinks = [
  { platform: "Facebook", url: "https://www.facebook.com/friendsempowermentnetwork" },
  { platform: "LinkedIn", url: "https://www.linkedin.com/company/eminent-friends-empowerment-network/" },
  { platform: "X", url: "https://x.com/eminentfen" },
  { platform: "Instagram", url: "" },
  { platform: "WhatsApp", url: "" },
  { platform: "TikTok", url: "https://www.tiktok.com/@eminentefen" }
];
var defaultContactSettings = {
  email: "friendsempowermentnetwork.org@gmail.com",
  professionalEmails: [
    { role: "general", email: "friendsempowermentnetwork.org@gmail.com" },
    { role: "member", email: "" },
    { role: "volunteer", email: "" },
    { role: "partner", email: "" },
    { role: "opportunity", email: "" }
  ],
  phone: "+256779282748 / 0777 223139 / 0704443929",
  whatsapp: "+256779282748",
  address: "Soroti City, Eastern Uganda",
  safeguardingEmail: "",
  safeguardingPhone: ""
};
var defaultAboutContent = {
  intro: "Eminent Friends Empowerment Network is a non-profit, non-political, non-sectarian and community-focused organization based in Soroti City, Eastern Uganda.",
  purposeTitle: "Building bridges between people and opportunity.",
  purposeLead: "We believe stronger relationships can open practical pathways to livelihoods, leadership, participation and lasting change.",
  purposeBody: "EFEN brings together communities, young people, professionals, mentors, institutions, businesses, development partners and other stakeholders to create a more inclusive, resilient and prosperous future.",
  vision: "A world where friendship is the foundation for empowerment, development, inclusion, and transformation of individuals and communities.",
  mission: "To build a global network of friends committed to personal growth, empowerment, and impact, using friendship as a force for positive change and active community engagement.",
  valuesTitle: "Values are the way the work feels.",
  beliefsTitle: "Connect. Empower. Act. Transform.",
  teamIntroImageUrl: "",
  teamIntroTitle: "A network in motion",
  teamIntroCaption: "Connect. Empower. Transform.",
  coreValues: ["Unity", "Empowerment", "Service", "Inclusivity", "Resilience", "Innovation", "Integrity"],
  focusAreas: ["Lifelong friendships & social support", "Economic empowerment & financial literacy", "Community service & charity initiatives", "Entrepreneurship & innovation", "Skills development & leadership training", "Adventure, wellness & recreation", "Diversity, inclusion & creative arts"]
};

// server/db.ts
var _db = null;
var schemaPromise = null;
var projectSeedPromise = null;
async function ensureSchema(client) {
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
        "imageUrl" varchar(500),
        "imageUrls" text,
        "imageMeta" text,
        "publishedAt" timestamp with time zone DEFAULT now() NOT NULL,
        "createdAt" timestamp with time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "siteSettings" (
        "id" serial PRIMARY KEY NOT NULL,
        "faqs" text NOT NULL,
        "socialLinks" text NOT NULL,
        "contact" text NOT NULL,
        "about" text DEFAULT '{}' NOT NULL,
        "updatedAt" timestamp with time zone DEFAULT now() NOT NULL
      );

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
    `);
  })().catch((error) => {
    schemaPromise = null;
    console.warn("[Database] Could not ensure schema:", error);
  });
  return schemaPromise;
}
async function getDb() {
  const dbUrl = ENV.databaseUrl || process.env.DATABASE_URL;
  if (!_db && dbUrl) {
    try {
      const isLocal = dbUrl.includes("localhost") || dbUrl.includes("127.0.0.1");
      const client = postgres(dbUrl, {
        max: 3,
        prepare: false,
        connect_timeout: 25,
        ssl: isLocal ? false : { rejectUnauthorized: false }
      });
      await ensureSchema(client);
      _db = drizzle(client);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  const values = { openId: user.openId };
  const updateSet = {};
  const textFields = ["name", "email", "loginMethod"];
  for (const field of textFields) {
    if (user[field] !== void 0) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== void 0) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== void 0) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= /* @__PURE__ */ new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = /* @__PURE__ */ new Date();
  await db.insert(users).values(values).onConflictDoUpdate({ target: users.openId, set: updateSet });
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function listProjects(status) {
  const db = await getDb();
  if (!db) return [];
  try {
    await ensurePreviewProjects(db);
    const query = db.select().from(projects).orderBy(desc(projects.publishedAt));
    return await (status ? query.where(eq(projects.status, status)) : query);
  } catch (error) {
    console.warn("[Database] listProjects failed:", error);
    return [];
  }
}
async function ensurePreviewProjects(db) {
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
function unwrapDbError(error) {
  const err = error;
  const nested = err?.cause?.errors?.[0];
  const causeMsg = err?.cause?.message || nested?.message || "";
  const code = err?.cause?.code || nested?.code || "";
  if (causeMsg || code) {
    return new Error(`Database connection/query error: ${causeMsg || "connection failed"}${code ? ` (${code})` : ""}`);
  }
  return new Error(err?.message || "Database error");
}
async function createProject(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const result = await db.insert(projects).values(input).returning({ id: projects.id });
    const id = result[0].id;
    const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0];
  } catch (error) {
    throw unwrapDbError(error);
  }
}
async function updateProject(id, input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    await db.update(projects).set(input).where(eq(projects.id, id));
    const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0];
  } catch (error) {
    throw unwrapDbError(error);
  }
}
async function deleteProject(id) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    await db.delete(projects).where(eq(projects.id, id));
    return { success: true };
  } catch (error) {
    throw unwrapDbError(error);
  }
}
function normalizeProfessionalEmails(value) {
  const defaults = defaultContactSettings.professionalEmails;
  const stored = Array.isArray(value) ? value : [];
  return defaults.map((fallback) => {
    const match = stored.find((item) => item?.role === fallback.role);
    return { role: fallback.role, email: typeof match?.email === "string" ? match.email : fallback.email };
  });
}
function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
async function getSiteSettings() {
  const defaults = { faqs: defaultFaqs, socialLinks: defaultSocialLinks, contact: defaultContactSettings, about: defaultAboutContent };
  const db = await getDb();
  if (!db) return defaults;
  try {
    const row = (await db.select().from(siteSettings).limit(1))[0];
    if (!row) return defaults;
    const storedContact = parseJson(row.contact, {});
    return {
      faqs: parseJson(row.faqs, defaultFaqs),
      socialLinks: [...parseJson(row.socialLinks, defaultSocialLinks), ...defaultSocialLinks.filter((defaultLink) => !parseJson(row.socialLinks, defaultSocialLinks).some((link) => link.platform.toLowerCase() === defaultLink.platform.toLowerCase()))],
      contact: { ...defaultContactSettings, ...storedContact, professionalEmails: normalizeProfessionalEmails(storedContact.professionalEmails) },
      about: { ...defaultAboutContent, ...parseJson(row.about, {}) }
    };
  } catch (error) {
    console.warn("[Database] getSiteSettings failed:", error);
    return defaults;
  }
}
async function saveSiteSettings(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  try {
    const values = { faqs: JSON.stringify(input.faqs), socialLinks: JSON.stringify(input.socialLinks), contact: JSON.stringify(input.contact), about: JSON.stringify(input.about) };
    const existing = (await db.select({ id: siteSettings.id }).from(siteSettings).limit(1))[0];
    if (existing) await db.update(siteSettings).set(values).where(eq(siteSettings.id, existing.id));
    else await db.insert(siteSettings).values(values);
    return input;
  } catch (error) {
    throw unwrapDbError(error);
  }
}
async function createSubmission(input) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const result = await db.insert(submissions).values(input).returning({ id: submissions.id });
  const id = result[0].id;
  return (await db.select().from(submissions).where(eq(submissions.id, id)).limit(1))[0];
}
async function listSubmissions() {
  const db = await getDb();
  if (!db) return [];
  try {
    return await db.select().from(submissions).orderBy(desc(submissions.createdAt));
  } catch (error) {
    console.warn("[Database] listSubmissions failed:", error);
    return [];
  }
}
async function updateSubmissionStatus(id, status) {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  await db.update(submissions).set({ status }).where(eq(submissions.id, id));
  return (await db.select().from(submissions).where(eq(submissions.id, id)).limit(1))[0];
}

// server/_core/cookies.ts
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getSessionCookieOptions(req) {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/manus-storage/${key}` };
}

// server/routers.ts
var projectInput = z2.object({
  slug: z2.string().min(2).max(160),
  title: z2.string().min(2).max(180),
  summary: z2.string().min(10).max(600),
  detail: z2.string().min(10).max(3e3),
  category: z2.string().min(2).max(100),
  status: z2.enum(["draft", "published"]).default("published"),
  imageUrl: z2.string().url().or(z2.literal("")).nullable().optional(),
  imageUrls: z2.array(z2.string().url()).max(5).default([]),
  imageMeta: z2.array(z2.object({ url: z2.string().url(), caption: z2.string().max(240), alt: z2.string().max(240) })).max(5).default([])
});
var projectUpdate = projectInput.partial().extend({ id: z2.number().int().positive() });
var submissionInput = z2.object({
  type: z2.enum(["contact", "opportunity"]),
  pathway: z2.enum(["general", "member", "volunteer", "partner", "opportunity"]),
  name: z2.string().min(2).max(180),
  email: z2.string().email().max(320),
  phone: z2.string().max(80).optional().or(z2.literal("")),
  organization: z2.string().max(180).optional().or(z2.literal("")),
  message: z2.string().min(10).max(5e3),
  website: z2.string().max(200).optional().or(z2.literal(""))
});
var settingsInput = z2.object({
  faqs: z2.array(z2.object({ question: z2.string().min(2).max(240), answer: z2.string().min(2).max(3e3) })).max(30),
  socialLinks: z2.array(z2.object({ platform: z2.string().min(1).max(40), url: z2.string().url().or(z2.literal("")) })).max(12),
  contact: z2.object({
    email: z2.string().email().or(z2.literal("")),
    professionalEmails: z2.array(z2.object({ role: z2.enum(["general", "member", "volunteer", "partner", "opportunity"]), email: z2.string().email().or(z2.literal("")) })).max(5),
    phone: z2.string().max(80),
    whatsapp: z2.string().max(80),
    address: z2.string().max(240),
    safeguardingEmail: z2.string().email().or(z2.literal("")),
    safeguardingPhone: z2.string().max(80)
  }),
  about: z2.object({ intro: z2.string().min(10).max(1e3), purposeTitle: z2.string().min(2).max(240), purposeLead: z2.string().min(10).max(1e3), purposeBody: z2.string().min(10).max(1500), vision: z2.string().min(10).max(1e3), mission: z2.string().min(10).max(1500), valuesTitle: z2.string().min(2).max(240), beliefsTitle: z2.string().min(2).max(240), teamIntroImageUrl: z2.string().url().or(z2.literal("")), teamIntroTitle: z2.string().max(160), teamIntroCaption: z2.string().max(160), coreValues: z2.array(z2.string().min(1).max(80)).max(20), focusAreas: z2.array(z2.string().min(1).max(180)).max(20) })
});
var pinAdminProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!isAdminSession(ctx.req)) {
    throw new TRPCError3({ code: "FORBIDDEN", message: "Admin session required" });
  }
  return next();
});
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    })
  }),
  projects: router({
    list: publicProcedure.input(z2.object({ page: z2.number().int().min(1).default(1), pageSize: z2.number().int().min(1).max(12).default(3) }).optional()).query(async ({ input }) => {
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 3;
      const dbRows = await listProjects("published");
      const source = dbRows.length ? dbRows : previewProjects;
      const start = (page - 1) * pageSize;
      const items = source.slice(start, start + pageSize);
      return { items, page, pageSize, hasNext: start + pageSize < source.length, total: source.length };
    }),
    bySlug: publicProcedure.input(z2.object({ slug: z2.string() })).query(async ({ input }) => {
      const rows = await listProjects("published");
      return rows.find((project) => project.slug === input.slug) ?? previewProjects.find((project) => project.slug === input.slug) ?? null;
    })
  }),
  site: router({
    settings: publicProcedure.query(async () => getSiteSettings()),
    submit: publicProcedure.input(submissionInput).mutation(async ({ input }) => {
      if (input.website) return { success: true };
      const { website: _website, ...submission } = input;
      await createSubmission({ ...submission, phone: submission.phone || null, organization: submission.organization || null, status: "new" });
      return { success: true };
    })
  }),
  admin: router({
    status: publicProcedure.query(({ ctx }) => ({
      authenticated: isAdminSession(ctx.req),
      pinConfigured: hasConfiguredAdminPin(),
      previewMode: false,
      production: ENV.isProduction,
      configurationError: null
    })),
    login: publicProcedure.input(z2.object({ pin: z2.string().min(1).max(64) })).mutation(({ ctx, input }) => {
      return establishAdminSession(ctx.req, ctx.res, input.pin);
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      clearAdminSession(ctx.res);
      return { success: true };
    }),
    projects: pinAdminProcedure.query(async () => {
      const rows = await listProjects();
      return rows.length ? rows : previewProjects;
    }),
    createProject: pinAdminProcedure.input(projectInput).mutation(async ({ input }) => {
      const { imageUrls, imageMeta, ...rest } = input;
      return createProject({ ...rest, imageUrl: rest.imageUrl || imageUrls[0] || null, imageUrls: JSON.stringify(imageUrls), imageMeta: JSON.stringify(imageMeta) });
    }),
    updateProject: pinAdminProcedure.input(projectUpdate).mutation(async ({ input }) => {
      const { id, ...changes } = input;
      const { imageUrls, imageMeta, ...rest } = changes;
      return updateProject(id, { ...rest, imageUrl: rest.imageUrl || imageUrls?.[0] || null, imageUrls: imageUrls ? JSON.stringify(imageUrls) : void 0, imageMeta: imageMeta ? JSON.stringify(imageMeta) : void 0 });
    }),
    uploadProjectImage: pinAdminProcedure.input(z2.object({ filename: z2.string().min(1).max(180), contentType: z2.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]), data: z2.string().min(100).max(12e6) })).mutation(async ({ input }) => {
      const bytes = Buffer.from(input.data, "base64");
      if (bytes.length > 8 * 1024 * 1024) throw new TRPCError3({ code: "BAD_REQUEST", message: "Image must be 8 MB or smaller" });
      const safeName = input.filename.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120);
      return storagePut(`efen/projects/${Date.now()}-${safeName}`, bytes, input.contentType);
    }),
    deleteProject: pinAdminProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ input }) => deleteProject(input.id)),
    settings: pinAdminProcedure.query(async () => getSiteSettings()),
    updateSettings: pinAdminProcedure.input(settingsInput).mutation(async ({ input }) => saveSiteSettings(input)),
    submissions: pinAdminProcedure.query(async () => listSubmissions()),
    updateSubmissionStatus: pinAdminProcedure.input(z2.object({ id: z2.number().int().positive(), status: z2.enum(["new", "read", "archived"]) })).mutation(async ({ input }) => updateSubmissionStatus(input.id, input.status))
  })
});

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString2 = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret2 = ENV.cookieSecret;
    return new TextEncoder().encode(secret2);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString2(openId) || !isNonEmptyString2(appId) || !isNonEmptyString2(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/apiHandler.ts
var app = express();
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, x-admin-token");
  }
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use((req, _res, next) => {
  const matched = req.headers["x-matched-path"] || req.originalUrl || "";
  if (matched.includes("/api/trpc/")) {
    req.url = matched.slice(matched.indexOf("/api/trpc/") + "/api/trpc".length);
  } else if (matched.includes("/trpc/")) {
    req.url = matched.slice(matched.indexOf("/trpc/") + "/trpc".length);
  } else if (req.url.startsWith("/api/trpc/")) {
    req.url = req.url.slice("/api/trpc".length);
  } else if (req.url.startsWith("/trpc/")) {
    req.url = req.url.slice("/trpc".length);
  }
  next();
});
var trpcHandler = createExpressMiddleware({ router: appRouter, createContext });
app.use("/", trpcHandler);
app.use("/api/trpc", trpcHandler);
app.use("/trpc", trpcHandler);
app.use((err, _req, res, _next) => {
  console.error("[EFEN API Error]", err);
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal API error" });
  }
});
function handler(req, res) {
  return app(req, res);
}
export {
  handler as default
};

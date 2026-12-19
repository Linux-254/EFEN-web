import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "../shared/const";
import { previewProjects } from "./content";
import { clearAdminSession, establishAdminSession, hasConfiguredAdminPin, isAdminSession } from "./adminAccess";
import { createProject, createSubmission, deleteProject, getDb, getSiteSettings, getStorageStatus, listProjects, listSubmissions, saveSiteSettings, updateProject, updateSubmissionStatus } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { ENV } from "./_core/env";
import { storagePut } from "./storage";

const isValidImageRef = (value: string) => {
  if (!value) return true;
  if (value.startsWith("/")) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};

const imageRefSchema = z.string().trim().refine(isValidImageRef, {
  message: "Use a valid image URL (https://...) or upload an image.",
});

const optionalEmailSchema = z.string().trim().refine(
  (value) => !value || z.string().email().safeParse(value).success,
  { message: "Enter a valid email address or leave blank." }
);

const normalizeSocialUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}([/?#].*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
};

const optionalUrlSchema = z
  .string()
  .transform(normalizeSocialUrl)
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:" || parsed.protocol === "tel:";
    } catch {
      return false;
    }
  }, { message: "Use a full URL starting with https://" });

const sanitizeSlug = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const projectInput = z.object({
  slug: z.string().trim().min(2).max(160).transform(sanitizeSlug).refine((v) => v.length >= 2, {
    message: "Slug must include at least 2 letters or numbers.",
  }),
  title: z.string().trim().min(2).max(180),
  summary: z.string().trim().min(4).max(1200),
  detail: z.string().trim().min(4).max(15000),
  category: z.string().trim().min(2).max(100),
  status: z.enum(["draft", "published"]).default("published"),
  imageUrl: imageRefSchema.nullable().optional(),
  imageUrls: z.array(imageRefSchema).max(5).default([]),
  imageMeta: z.array(z.object({ url: imageRefSchema, caption: z.string().trim().max(400), alt: z.string().trim().max(400) })).max(5).default([]),
});

const projectUpdate = z.object({
  id: z.number().int().positive(),
  slug: z.string().trim().min(2).max(160).transform(sanitizeSlug).refine((v) => v.length >= 2, {
    message: "Slug must include at least 2 letters or numbers.",
  }).optional(),
  title: z.string().trim().min(2).max(180).optional(),
  summary: z.string().trim().min(4).max(1200).optional(),
  detail: z.string().trim().min(4).max(15000).optional(),
  category: z.string().trim().min(2).max(100).optional(),
  status: z.enum(["draft", "published"]).optional(),
  imageUrl: imageRefSchema.nullable().optional(),
  imageUrls: z.array(imageRefSchema).max(5).optional(),
  imageMeta: z.array(z.object({ url: imageRefSchema, caption: z.string().trim().max(400), alt: z.string().trim().max(400) })).max(5).optional(),
});

const submissionInput = z.object({
  type: z.enum(["contact", "opportunity"]),
  pathway: z.enum(["general", "member", "volunteer", "partner", "opportunity"]),
  name: z.string().trim().min(2).max(180),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(80).optional().or(z.literal("")),
  organization: z.string().trim().max(180).optional().or(z.literal("")),
  message: z.string().trim().min(10).max(5000),
  website: z.string().max(200).optional().or(z.literal("")),
});

const settingsInput = z.object({
  faqs: z.array(z.object({
    question: z.string().trim().min(1, "Question is required").max(500),
    answer: z.string().trim().min(1, "Answer is required").max(6000),
  })).max(50),
  socialLinks: z.array(z.object({ platform: z.string().trim().min(1, "Platform name is required").max(80), url: optionalUrlSchema })).max(20),
  contact: z.object({
    email: optionalEmailSchema,
    professionalEmails: z.array(z.object({ role: z.enum(["general", "member", "volunteer", "partner", "opportunity"]), email: optionalEmailSchema })).max(5),
    phone: z.string().trim().max(160),
    whatsapp: z.string().trim().max(160),
    address: z.string().trim().max(400),
    safeguardingEmail: optionalEmailSchema,
    safeguardingPhone: z.string().trim().max(160),
  }),
  about: z.object({
    intro: z.string().trim().max(5000),
    purposeTitle: z.string().trim().max(500),
    purposeLead: z.string().trim().max(3000),
    purposeBody: z.string().trim().max(10000),
    vision: z.string().trim().max(3000),
    mission: z.string().trim().max(5000),
    valuesTitle: z.string().trim().max(1000),
    beliefsTitle: z.string().trim().max(1000),
    teamIntroImageUrl: imageRefSchema.default(""),
    teamIntroTitle: z.string().trim().max(300).default("A network in motion"),
    teamIntroCaption: z.string().trim().max(300).default("Connect. Empower. Transform."),
    coreValues: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
    focusAreas: z.array(z.string().trim().min(1).max(500)).max(30).default([]),
  }),
});

const pinAdminProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!isAdminSession(ctx.req)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin session required" });
  }
  return next();
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  projects: router({
    list: publicProcedure.input(z.object({ page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(24).default(9), category: z.string().trim().optional() }).optional()).query(async ({ input }) => {
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 9;
      const category = input?.category?.trim();
      const dbRows = await listProjects("published");
      const allSource = dbRows.length ? dbRows : previewProjects;
      const categories = Array.from(new Set(allSource.map((p) => p.category).filter(Boolean))).sort();
      const source = category && category.toLowerCase() !== "all"
        ? allSource.filter((p) => p.category.toLowerCase() === category.toLowerCase())
        : allSource;
      const start = (page - 1) * pageSize;
      const items = source.slice(start, start + pageSize);
      return { items, page, pageSize, hasNext: start + pageSize < source.length, total: source.length, categories };
    }),
    bySlug: publicProcedure.input(z.object({ slug: z.string() })).query(async ({ input }) => {
      const rows = await listProjects("published");
      const source = rows.length ? rows : previewProjects;
      return source.find((project) => project.slug === input.slug) ?? previewProjects.find((project) => project.slug === input.slug) ?? null;
    }),
  }),
  site: router({
    settings: publicProcedure.query(async () => getSiteSettings()),
    submit: publicProcedure.input(submissionInput).mutation(async ({ input }) => {
      if (input.website) return { success: true as const };
      const { website: _website, ...submission } = input;
      await createSubmission({ ...submission, phone: submission.phone || null, organization: submission.organization || null, status: "new" });
      return { success: true as const };
    }),
  }),
  admin: router({
    status: publicProcedure.query(async ({ ctx }) => {
      const authenticated = isAdminSession(ctx.req);
      if (authenticated) {
        await getDb();
      }
      const storage = getStorageStatus();
      return {
        authenticated,
        pinConfigured: hasConfiguredAdminPin(),
        previewMode: storage.mode === "memory",
        storage,
        production: ENV.isProduction,
        configurationError: null,
      };
    }),
    login: publicProcedure.input(z.object({ pin: z.string().min(1).max(64) })).mutation(({ ctx, input }) => {
      return establishAdminSession(ctx.req, ctx.res, input.pin);
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      clearAdminSession(ctx.res);
      return { success: true } as const;
    }),
    projects: pinAdminProcedure.query(async () => {
      const rows = await listProjects();
      return rows;
    }),
    createProject: pinAdminProcedure.input(projectInput).mutation(async ({ input }) => {
      const cleanedUrls = input.imageUrls.filter(Boolean);
      const cleanedMeta = input.imageMeta.filter((m) => m.url);
      const coverUrl = input.imageUrl || cleanedUrls[0] || null;
      try {
        return await createProject({
          slug: input.slug,
          title: input.title,
          summary: input.summary,
          detail: input.detail,
          category: input.category,
          status: input.status,
          imageUrl: coverUrl,
          imageUrls: JSON.stringify(cleanedUrls),
          imageMeta: JSON.stringify(cleanedMeta),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not create project";
        if (msg.includes("23505") || msg.toLowerCase().includes("duplicate")) {
          throw new TRPCError({ code: "CONFLICT", message: `A project with the slug "${input.slug}" already exists. Choose a unique slug.` });
        }
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
      }
    }),
    updateProject: pinAdminProcedure.input(projectUpdate).mutation(async ({ input }) => {
      const { id, imageUrls, imageMeta, imageUrl, ...rest } = input;
      const patch: Record<string, unknown> = { ...rest, updatedAt: new Date() };
      if (imageUrls !== undefined) {
        const cleanedUrls = imageUrls.filter(Boolean);
        patch.imageUrls = JSON.stringify(cleanedUrls);
        patch.imageUrl = imageUrl !== undefined ? (imageUrl || cleanedUrls[0] || null) : (cleanedUrls[0] || null);
      } else if (imageUrl !== undefined) {
        patch.imageUrl = imageUrl || null;
      }
      if (imageMeta !== undefined) {
        patch.imageMeta = JSON.stringify(imageMeta.filter((m) => m.url));
      }
      try {
        const updated = await updateProject(id, patch);
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        return updated;
      } catch (err) {
        if (err instanceof TRPCError) throw err;
        const msg = err instanceof Error ? err.message : "Could not update project";
        if (msg.includes("23505") || msg.toLowerCase().includes("duplicate")) {
          throw new TRPCError({ code: "CONFLICT", message: "Another project already uses that slug. Choose a unique slug." });
        }
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
      }
    }),
    uploadProjectImage: pinAdminProcedure.input(z.object({ filename: z.string().min(1).max(180), contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]), data: z.string().min(32).max(12_000_000) })).mutation(async ({ input }) => {
      const bytes = Buffer.from(input.data, "base64");
      if (bytes.length > 8 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Image must be 8 MB or smaller" });
      if (ENV.forgeApiUrl && ENV.forgeApiKey) {
        try {
          const safeName = input.filename.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-120);
          return await storagePut(`efen/projects/${Date.now()}-${safeName}`, bytes, input.contentType);
        } catch (err) {
          console.warn("[Upload] External storage failed, falling back to inline WebP data URL:", err);
        }
      }
      if (bytes.length > 2 * 1024 * 1024) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Compressed image is still too large (max 2 MB). Try a smaller photo or paste an external image URL." });
      }
      return {
        key: `inline-${Date.now()}`,
        url: `data:${input.contentType};base64,${input.data}`,
      };
    }),
    deleteProject: pinAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
      try {
        return await deleteProject(input.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not delete project";
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
      }
    }),
    settings: pinAdminProcedure.query(async () => getSiteSettings()),
    updateSettings: pinAdminProcedure.input(settingsInput).mutation(async ({ input }) => {
      try {
        return await saveSiteSettings(input);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not save site settings";
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
      }
    }),
    submissions: pinAdminProcedure.query(async () => listSubmissions()),
    updateSubmissionStatus: pinAdminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "read", "archived"]) })).mutation(async ({ input }) => {
      try {
        return await updateSubmissionStatus(input.id, input.status);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not update message status";
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msg });
      }
    }),
  }),
});

export type AppRouter = typeof appRouter;

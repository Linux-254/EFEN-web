import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";

const app = express();

// CORS & Preflight headers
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

app.get(["/api/health", "/health"], (_req, res) => {
  res.status(200).json({ ok: true });
});

// Path normalizer: if Vercel stripped or rewrote the path, restore the tRPC procedure path without losing query params
app.use((req, _res, next) => {
  const rawOriginal = req.originalUrl || req.url || "";
  const queryIndex = rawOriginal.indexOf("?");
  const queryString = queryIndex >= 0 ? rawOriginal.slice(queryIndex) : "";
  const matched = (req.headers["x-matched-path"] as string) || rawOriginal;

  let nextPath: string | null = null;
  if (matched.includes("/api/trpc/")) {
    nextPath = matched.slice(matched.indexOf("/api/trpc/") + "/api/trpc".length);
  } else if (matched.includes("/trpc/")) {
    nextPath = matched.slice(matched.indexOf("/trpc/") + "/trpc".length);
  } else if (req.url.startsWith("/api/trpc/")) {
    nextPath = req.url.slice("/api/trpc".length);
  } else if (req.url.startsWith("/trpc/")) {
    nextPath = req.url.slice("/trpc".length);
  }

  if (nextPath !== null) {
    req.url = nextPath.includes("?") ? nextPath : `${nextPath}${queryString}`;
  }
  next();
});

const trpcHandler = createExpressMiddleware({ router: appRouter, createContext });
app.use("/", trpcHandler);
app.use("/api/trpc", trpcHandler);
app.use("/trpc", trpcHandler);

// Catch-all error middleware prevents unhandled rejections from crashing the serverless worker
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[EFEN API Error]", err);
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal API error" });
  }
});

export default function handler(req: express.Request, res: express.Response) {
  return app(req, res);
}

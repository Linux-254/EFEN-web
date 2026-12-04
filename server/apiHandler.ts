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

// Path normalizer: if Vercel stripped or rewrote the path, restore the tRPC procedure path
app.use((req, _res, next) => {
  const matched = (req.headers["x-matched-path"] as string) || req.originalUrl || "";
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

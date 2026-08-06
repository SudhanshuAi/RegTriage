import { Hono } from "hono";

export const healthRoutes = new Hono();

healthRoutes.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "regtriage-api",
    timestamp: new Date().toISOString(),
  }),
);

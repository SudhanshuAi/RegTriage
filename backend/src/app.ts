import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { actionItemRoutes } from "./routes/action-items.js";
import { directiveRoutes } from "./routes/directives.js";
import { healthRoutes } from "./routes/health.js";

export function createApp() {
  const app = new Hono();

  app.use("*", logger());

  app.use(
    "*",
    cors({
      origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
      allowMethods: ["GET", "PATCH", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
    }),
  );

  app.get("/", (c) =>
    c.json({
      name: "RegTriage API",
      ok: true,
      try: ["/api/health", "/api/action-items", "/api/directives"],
    }),
  );

  app.route("/api", healthRoutes);
  app.route("/api/directives", directiveRoutes);
  app.route("/api/action-items", actionItemRoutes);

  app.notFound((c) => c.json({ error: "Not found" }, 404));

  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Internal server error" }, 500);
  });

  return app;
}

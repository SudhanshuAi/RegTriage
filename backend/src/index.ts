import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { prisma } from "./db.js";

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

const server = serve({ fetch: app.fetch, port }, () => {
  console.log(`RegTriage API listening on http://localhost:${port}`);
});

async function shutdown() {
  console.log("Shutting down…");
  await prisma.$disconnect();
  server.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

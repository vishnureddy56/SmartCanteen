import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { connectDB, disconnectDB } from "./server/config/db.js";
import apiV1Routes from "./server/routes/index.js";
import { requestLogger } from "./server/middleware/requestLogger.js";
import { notFoundHandler } from "./server/middleware/notFound.js";
import { errorHandler } from "./server/middleware/errorHandler.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

// Mount API v1 routes
app.use("/api/v1", apiV1Routes);
app.use("/api/v1/*", notFoundHandler);

// Serve only public Phase 1 frontend files (never expose server/ or .env)
app.use("/assets", express.static(path.join(__dirname, "assets")));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/index.html", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/style.css", (req, res) => res.sendFile(path.join(__dirname, "style.css")));
app.get("/app.js", (req, res) => res.sendFile(path.join(__dirname, "app.js")));
app.get("/menu.json", (req, res) => res.sendFile(path.join(__dirname, "menu.json")));

// Global error handler
app.use(errorHandler);

let httpServer = null;

const gracefulShutdown = async (signal) => {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
    console.log("HTTP server closed.");
  }
  await disconnectDB();
  process.exit(0);
};

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  console.error("[Unhandled Rejection]", reason);
});

const startServer = async () => {
  await connectDB();
  httpServer = app.listen(PORT, () => {
    console.log(`Smart Canteen Server running at http://localhost:${PORT}`);
  });
};

// Only auto-start when run directly (not when imported in tests)
const isDirectRun = path.resolve(process.argv[1] || "") === __filename;
if (isDirectRun) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  });
}

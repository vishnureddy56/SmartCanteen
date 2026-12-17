import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { connectDB, disconnectDB } from "./config/db.js";
import apiV1Routes from "./routes/index.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, "../frontend");

export const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

// Mount API v1 routes
app.use("/api/v1", apiV1Routes);
app.use("/api/v1/*", notFoundHandler);

// Serve static frontend files from frontend/
app.use(express.static(FRONTEND_DIR));
app.get("/", (req, res) => res.sendFile(path.join(FRONTEND_DIR, "index.html")));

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

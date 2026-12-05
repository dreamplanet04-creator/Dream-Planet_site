
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { db } from "./config/firebase.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim())
      : false,
  }),
);

app.use(express.json());

// Basic API health check
app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "API is healthy" });
});

// Firebase Firestore connection check
app.get("/api/health/firebase", async (_req, res, next) => {
  try {
    await db.doc("_system/connection-check").get();

    res.json({
      success: true,
      message: "Firebase Firestore connected successfully",
      projectId: process.env.FIREBASE_PROJECT_ID,
    });
  } catch (error) {
    next(error);
  }
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Central error handler
const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next,
) => {
  const candidateStatus =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;

  const status =
    typeof candidateStatus === "number" &&
    candidateStatus >= 400 &&
    candidateStatus < 600
      ? candidateStatus
      : 500;

  if (status >= 500) {
    console.error(error);
  }

  res.status(status).json({
    success: false,
    message:
      status < 500 && error instanceof Error
        ? error.message
        : "Internal server error",
  });
};

app.use(errorHandler);

export default app;

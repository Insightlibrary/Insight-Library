import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.js";

const required = ["MONGO_URI", "JWT_SECRET", "PAYSTACK_SECRET_KEY", "B2_KEY_ID", "B2_APPLICATION_KEY", "B2_BUCKET_NAME"];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) { console.error(`Missing required environment variables: ${missing.join(", ")}`); process.exit(1); }
if (process.env.JWT_SECRET.length < 32) { console.error("JWT_SECRET must contain at least 32 characters"); process.exit(1); }

const port = Number(process.env.PORT) || 5000;
try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000, autoIndex: process.env.NODE_ENV !== "production" });
  console.log("MongoDB connected");
  const server = app.listen(port, () => console.log(`Insight-Library API listening on ${port}`));
  const shutdown = async (signal) => { console.log(`${signal} received; shutting down`); server.close(async () => { await mongoose.disconnect(); process.exit(0); }); setTimeout(() => process.exit(1), 10000).unref(); };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
} catch (error) { console.error("Startup failed:", error); process.exit(1); }

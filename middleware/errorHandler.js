export function notFoundHandler(req, res, next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number(error.statusCode || error.status) || (error.name === "ValidationError" ? 400 : error.name === "CastError" ? 400 : error.code === 11000 ? 409 : 500);
  if (status >= 500) {
    console.error("API error:", error);
    // Logging is best-effort: a database outage must not prevent the error response.
    if (process.env.MONGO_URI) {
      import("../models/AdminLog.js").then(({ default: AdminLog }) => AdminLog.create({ level: "error", message: String(error.message || "Unknown error").slice(0, 2000), method: req.method, path: req.originalUrl, statusCode: status, stack: String(error.stack || "").slice(0, 12000) })).catch((logError) => console.error("Could not persist admin log:", logError.message));
    }
  }
  const message = status >= 500 ? "An unexpected server error occurred" : error.message;
  res.status(status).json({ success: false, message, ...(error.details ? { details: error.details } : {}) });
}

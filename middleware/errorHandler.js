export function notFoundHandler(req, res, next) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number(error.statusCode || error.status) || (error.name === "ValidationError" ? 400 : error.name === "CastError" ? 400 : error.code === 11000 ? 409 : 500);
  if (status >= 500) console.error("API error:", error);
  const message = status >= 500 ? "An unexpected server error occurred" : error.message;
  res.status(status).json({ success: false, message, ...(error.details ? { details: error.details } : {}) });
}

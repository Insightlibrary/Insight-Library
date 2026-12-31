function safeRequestPath(req) {
  const rawPath = String(req.path || req.originalUrl || "/")
    .split(/[?#]/, 1)[0];

  return rawPath
    .split("/")
    .map((segment) => {
      if (
        segment.length >= 24 ||
        /^[^/]+@[^/]+\.[^/]+$/.test(segment)
      ) {
        return "[redacted]";
      }

      return segment;
    })
    .join("/");
}

export function notFoundHandler(req, res, next) {
  const path = safeRequestPath(req);

  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${path}`
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status =
    Number(error.statusCode || error.status) ||
    (
      error.name === "ValidationError" ? 400 :
      error.name === "CastError" ? 400 :
      error.code === 11000 ? 409 :
      500
    );

  if (status >= 500) {
    const path = safeRequestPath(req);

    console.error("API request failed", {
      method: req.method,
      path,
      statusCode: status
    });

    // Store only safe operational information, never raw error details.
    if (process.env.MONGO_URI) {
      import("../models/AdminLog.js")
        .then(({ default: AdminLog }) =>
          AdminLog.create({
            level: "error",
            message: "An internal server error occurred.",
            method: String(req.method || "UNKNOWN").slice(0, 20),
            path: path.slice(0, 500),
            statusCode: status
          })
        )
        .catch(() => {
          console.error("Could not persist admin error log.");
        });
    }
  }

  const message =
    status >= 500
      ? "An unexpected server error occurred"
      : error.message;

  res.status(status).json({
    success: false,
    message,
    ...(error.details ? { details: error.details } : {})
  });
}

import { invalidateDatabaseReadiness } from "../config/database.js";
import { databaseFailure } from "../utils/databaseErrors.js";
import { logEvent } from "../utils/logger.js";
export default function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status =
    Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;
  let message = error.message,
    code =
      error.code === "LEGACY_ID_INDEX_MIGRATION_REQUIRED"
        ? error.code
        : "REQUEST_FAILED";
  const dbError = databaseFailure(error);
  if (dbError || error.code === "DB_UNAVAILABLE") {
    invalidateDatabaseReadiness();
    status = 503;
    code = dbError || "DB_UNAVAILABLE";
    message =
      "The database is temporarily unavailable. Please try again shortly.";
  } else if (error.name === "MulterError") {
    status = 400;
    message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Each image must be 5 MB or smaller"
        : "Invalid upload (maximum 8 files per request)";
    code = "INVALID_UPLOAD";
  } else if (error.code === 11000) {
    status = 409;
    message = "Record already exists";
    code = "DUPLICATE_RECORD";
  } else if (error.name === "ValidationError" || error.name === "CastError") {
    status = 400;
    message = "Invalid input";
    code = "INVALID_INPUT";
  } else if (error.type === "entity.parse.failed") {
    status = 400;
    message = "Invalid JSON body";
    code = "INVALID_JSON";
  }
  if (status === 500) {
    message = "Internal server error";
    code = "INTERNAL_ERROR";
  }
  if (status === 503) res.set("Retry-After", "3");
  if (status >= 500)
    logEvent("error", "request.failed", {
      requestId: req.requestId,
      method: req.method,
      path: req.baseUrl + (req.route?.path || ""),
      status,
      code,
      error,
    });
  return res
    .status(status)
    .json({ success: false, message, code, requestId: req.requestId });
}

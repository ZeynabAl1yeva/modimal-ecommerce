import { databaseErrorSummary } from "./databaseErrors.js";
export function logEvent(
  level,
  event,
  { requestId, method, path, status, code, attempt, readyState, error } = {},
) {
  const record = { time: new Date().toISOString(), level, event };
  // Callers provide static paths (no query strings), never bodies, headers or environment values.
  for (const [key, value] of Object.entries({
    requestId,
    method,
    path,
    status,
    code,
    attempt,
    readyState,
  }))
    if (value !== undefined) record[key] = value;
  if (error) record.error = databaseErrorSummary(error);
  const write =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : console.info;
  write(JSON.stringify(record));
}

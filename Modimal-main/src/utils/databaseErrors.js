const unavailableNames = new Set([
  "MongoNetworkError",
  "MongoNetworkTimeoutError",
  "MongoServerSelectionError",
  "MongooseServerSelectionError",
  "MongoNotConnectedError",
  "MongoTopologyClosedError",
  "MongoServerClosedError",
  "MongoPoolClearedError",
  "PoolClearedError",
  "MongoWaitQueueTimeoutError",
  "MongoOperationTimeoutError",
]);
const unavailableCodes = new Set([
  6,
  7,
  50,
  89,
  91,
  189,
  262,
  9001,
  11600,
  11602,
  13435,
  13436,
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
]);
export function databaseFailure(error) {
  const seen = new Set();
  let current = error;
  while (current && !seen.has(current)) {
    seen.add(current);
    if (current.code === 18) return "DB_AUTHENTICATION_FAILED";
    if (current.code === 13 && current.name === "MongoServerError")
      return "DB_AUTHORIZATION_FAILED";
    if (
      unavailableNames.has(current.name) ||
      unavailableCodes.has(current.code) ||
      String(current.code || "").startsWith("ERR_SSL_") ||
      String(current.code || "").startsWith("ERR_TLS_")
    )
      return "DB_UNAVAILABLE";
    if (
      current.name === "MongooseError" &&
      /buffering timed out|before initial connection/i.test(
        current.message || "",
      )
    )
      return "DB_UNAVAILABLE";
    current = current.cause;
  }
  return null;
}
// Allowlisted diagnostics: never return raw messages, stacks, URIs, commands or credentials.
export function databaseErrorSummary(error) {
  const seen = new Set(),
    signals = new Set(),
    codes = new Set(),
    names = new Set();
  function visit(e, depth = 0) {
    if (!e || seen.has(e) || depth > 6) return;
    seen.add(e);
    if (
      typeof e.name === "string" &&
      /^[A-Za-z][A-Za-z0-9]{0,80}$/.test(e.name)
    )
      names.add(e.name);
    if (
      typeof e.code === "number" ||
      /^(ERR_(SSL|TLS)_[A-Z0-9_]+|E(CONNREFUSED|CONNRESET|NOTFOUND|TIMEDOUT))$/.test(
        String(e.code),
      )
    )
      codes.add(e.code);
    const message = String(e.message || "");
    if (/TLSV1_ALERT_INTERNAL_ERROR|tlsv1 alert internal error/i.test(message))
      signals.add("TLSV1_ALERT_INTERNAL_ERROR");
    if (/certificate|CERT_/i.test(message))
      signals.add("CERTIFICATE_VALIDATION_FAILED");
    if (/buffering timed out/i.test(message))
      signals.add("MONGOOSE_BUFFERING_TIMEOUT");
    if (/authenticat/i.test(message)) signals.add("AUTHENTICATION_ERROR");
    visit(e.cause, depth + 1);
    if (e.reason?.servers instanceof Map)
      for (const server of e.reason.servers.values())
        visit(server.error, depth + 1);
  }
  visit(error);
  return { names: [...names], codes: [...codes], signals: [...signals] };
}

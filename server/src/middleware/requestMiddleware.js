import { randomUUID } from "node:crypto";
export default function requestIdentity(req, res, next) {
  req.requestId = randomUUID();
  res.set("X-Request-ID", req.requestId);
  next();
}

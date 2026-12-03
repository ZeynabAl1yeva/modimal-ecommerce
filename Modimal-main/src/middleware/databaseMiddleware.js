import { checkDatabaseReady } from "../config/database.js";
export default async function requireDatabase(_req, _res, next) {
  await checkDatabaseReady();
  next();
}

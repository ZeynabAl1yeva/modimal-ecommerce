import "dotenv/config";
import { configureDns } from "../src/config/dns.js";
import mongoose from "mongoose";
import { migrateProductIdentityIndexes } from "../src/services/productIdentityIndexes.js";
import { databaseErrorSummary } from "../src/utils/databaseErrors.js";
// No model imports: dry-run cannot trigger automatic collection or index creation.
let client;
try {
  configureDns();
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  client = new mongoose.mongo.MongoClient(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  await client.connect();
  const result = await migrateProductIdentityIndexes(
    client.db().collection("products"),
    { apply: process.argv.includes("--apply") },
  );
  console.log(JSON.stringify(result));
  if (!result.apply)
    console.log(
      "Dry run only. To apply this index-only migration: npm run products:migrate-identifiers -- --apply",
    );
} catch (error) {
  console.error(
    JSON.stringify({
      message:
        "Product identifier index migration failed; product records were not modified",
      error: databaseErrorSummary(error),
    }),
  );
  process.exitCode = 1;
} finally {
  if (client) await client.close();
}

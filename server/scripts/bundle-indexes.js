import mongoose from "mongoose";
import { configureDns } from "../src/config/dns.js";
import Bundle from "../src/models/Bundle.js";
import CheckoutReceipt from "../src/models/CheckoutReceipt.js";
const args = process.argv.slice(2);
if (
  args.some((arg) => !["--apply", "--dry-run"].includes(arg)) ||
  (args.includes("--apply") && args.includes("--dry-run"))
)
  throw new Error("Use --dry-run (default) or --apply");
const models = [Bundle, CheckoutReceipt];
console.log(
  "New indexes only; no existing records, indexes or collections are removed:",
);
for (const model of models)
  console.log(model.collection.name, JSON.stringify(model.schema.indexes()));
if (!args.includes("--apply"))
  console.log(
    "Dry run: no database connection or writes. After approval, run npm run bundles:indexes -- --apply.",
  );
else {
  await import("dotenv/config");
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  try {
    configureDns();
    await mongoose.connect(process.env.MONGO_URI, {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 5000,
    });
    for (const model of models) await model.createIndexes();
    console.log(
      "Bundle and checkout receipt indexes installed. Existing product data preserved.",
    );
  } catch {
    console.error(
      "Index setup failed; inspect the database connection and resolve any existing duplicate bundle slugs or checkout keys before retrying. No records were deleted.",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

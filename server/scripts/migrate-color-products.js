import "dotenv/config";
import { configureDns } from "../src/config/dns.js";
import mongoose from "mongoose";
try {
  configureDns();
  if (
    process.argv
      .slice(2)
      .some((arg) => !["--apply", "--dry-run"].includes(arg)) ||
    (process.argv.includes("--apply") && process.argv.includes("--dry-run"))
  )
    throw new Error("Use --dry-run or --apply");
  mongoose.set("autoIndex", false);
  mongoose.set("autoCreate", false);
  // Disable automatic initialization before importing any model, including environment helpers.
  const { validateEnvironment } = await import("../src/config/environment.js");
  const { migrateColorProducts } =
    await import("../src/services/colorProductMigration.js");
  validateEnvironment({ auth: false });
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  const result = await migrateColorProducts({
    apply: process.argv.includes("--apply"),
  });
  console.log(JSON.stringify(result, null, 2));
  if (!result.apply)
    console.log(
      "Dry run only. No records or indexes changed. Review conflicts and stock allocation before using --apply.",
    );
} catch {
  console.error(
    "Color migration failed. Check database access, replica-set support, slug conflicts and the legacy ID index. Earlier groups may have committed; rerunning is safe and skips completed groups. No products were deleted.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

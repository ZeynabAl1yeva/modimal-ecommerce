import { join } from "node:path";
import "dotenv/config";
import mongoose from "mongoose";
import { readFile, access } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import Product from "../src/models/Product.js";
import Category from "../src/models/Category.js";
import Collection from "../src/models/Collection.js";
import { connectDatabase } from "../src/config/database.js";
import { validateEnvironment } from "../src/config/environment.js";
export async function readSeedData() {
  const read = async (name) =>
    JSON.parse(
      await readFile(
        process.env.NODE_ENV === "test" && process.env.TEST_SEED_DIR
          ? join(process.env.TEST_SEED_DIR, name + ".json")
          : new URL("../data/" + name + ".json", import.meta.url),
        "utf8",
      ),
    );
  return {
    categories: await read("categories"),
    collections: await read("collections"),
    products: await read("products"),
  };
}
export async function validateSeedData(data) {
  for (const [key, Model, unique] of [
    ["categories", Category, "slug"],
    ["collections", Collection, "slug"],
    ["products", Product, "id"],
  ]) {
    if (!Array.isArray(data[key]) || !data[key].length)
      throw new Error("Seed " + key + " must be a nonempty array");
    const seen = new Set(),
      slugs = new Set();
    for (const inputRecord of data[key]) {
      const record =
        key === "products"
          ? Object.fromEntries(
              Object.entries(inputRecord).filter(
                ([field]) => field !== "material",
              ),
            )
          : inputRecord;
      if (
        seen.has(record[unique]) ||
        (key === "products" && slugs.has(record.slug))
      )
        throw new Error("Duplicate seed identifier in " + key);
      seen.add(record[unique]);
      slugs.add(record.slug);
      await new Model(record).validate();
    }
  }
  const categories = new Set(data.categories.map((c) => c.slug)),
    collections = new Set(data.collections.map((c) => c.slug));
  for (const p of data.products) {
    if (
      !categories.has(p.category) ||
      p.collections.some((c) => !collections.has(c))
    )
      throw new Error("Invalid category or collection reference for " + p.id);
    for (const image of p.images)
      await access(
        fileURLToPath(new URL("../public" + image, import.meta.url)),
      );
  }
}
export async function seedData(data) {
  data ??= await readSeedData();
  // Validate the entire dataset before performing any database writes.
  await validateSeedData(data);
  await Promise.all([Category.init(), Collection.init(), Product.init()]);
  const result = {};
  for (const [key, Model, unique] of [
    ["categories", Category, "slug"],
    ["collections", Collection, "slug"],
    ["products", Product, "id"],
  ]) {
    result[key] = { inserted: 0, updated: 0, unchanged: 0 };
    for (const inputRecord of data[key]) {
      // Ignore retired input without deleting or replacing existing stored values.
      const record =
        key === "products"
          ? Object.fromEntries(
              Object.entries(inputRecord).filter(
                ([field]) => field !== "material",
              ),
            )
          : inputRecord;
      const existing = await Model.findOne({ [unique]: record[unique] }).lean();
      const differs =
        !existing ||
        Object.keys(record).some(
          (k) => JSON.stringify(existing[k]) !== JSON.stringify(record[k]),
        );
      if (!differs) {
        result[key].unchanged++;
        continue;
      }
      const r = await Model.updateOne(
        { [unique]: record[unique] },
        { $set: record },
        { upsert: true, runValidators: true },
      );
      result[key][r.upsertedCount ? "inserted" : "updated"]++;
    }
  }
  return result;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    validateEnvironment({ auth: false });
    const data = await readSeedData();
    await validateSeedData(data);
    await connectDatabase();
    console.log("Seed completed:", JSON.stringify(await seedData(data)));
    console.log("Users and unrelated records were preserved.");
  } catch {
    console.error(
      "Seed failed. Check seed data, local image files, MONGO_URI, and Atlas access. No database or collections were dropped.",
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

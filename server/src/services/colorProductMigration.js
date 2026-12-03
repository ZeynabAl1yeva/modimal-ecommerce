import mongoose from "mongoose";
import Product from "../models/Product.js";
import {
  variantsOf,
  baseName,
  colorName,
  colorSlug,
  colorRecord,
  withCatalogTransaction,
} from "./productGroups.js";
import { ownColorVariant } from "../utils/productColors.js";
import {
  assertOptionalLegacyId,
  inspectProductIdentityIndexes,
  blockingLegacyIdIndexes,
} from "./productIdentityIndexes.js";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export async function migrateColorProducts({ apply = false } = {}) {
  const all = await Product.find().lean(),
    byId = new Map(all.map((p) => [String(p._id), p]));
  const families = new Map();
  for (const p of all) {
    const key = String(p.productGroupId || p._id);
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(p);
  }
  const work = [],
    conflicts = [];
  for (const [key, members] of families) {
    const active = members.filter((p) => !p.archivedAt);
    if (
      !active.length ||
      active.every((p) => p.baseProductName && p.colorVariants?.length === 1)
    )
      continue;
    const root = active.find((p) => String(p._id) === key) || active[0];
    const groupId = root.productGroupId || root._id;
    const definitions = new Map();
    for (const p of active) {
      const own = ownColorVariant(p);
      if (
        definitions.has(own.slug) &&
        definitions.get(own.slug).old &&
        String(definitions.get(own.slug).old._id) !== String(p._id)
      ) {
        conflicts.push("Duplicate existing family color: " + own.slug);
      }
      definitions.set(own.slug, { variant: own, old: p });
    }
    for (const p of active)
      for (const v of variantsOf(p)) {
        const pointer = v.productId && byId.get(v.productId);
        if (
          pointer &&
          members.some((m) => String(m._id) === String(pointer._id))
        )
          continue;
        if (members.some((m) => m.defaultColor === v.slug)) continue; // Includes archived members; never resurrect them.
        if (!definitions.has(v.slug)) definitions.set(v.slug, { variant: v });
      }
    const values = [...definitions.values()],
      base =
        root.baseProductName ||
        baseName(
          root.name,
          values.map((v) => v.variant),
        );
    const uniform = active.every((p) => p.name === root.name);
    const main = ownColorVariant(root);
    let groupSlug = root.groupSlug || root.slug;
    while (groupSlug.endsWith("-" + main.slug))
      groupSlug = groupSlug.slice(0, -(main.slug.length + 1));
    if (!groupSlug) groupSlug = root.slug;
    const operations = values.map(({ variant, old }) => {
      if (!old) {
        const _id = new mongoose.Types.ObjectId();
        const record = colorRecord(root, variant, {
          _id,
          productGroupId: groupId,
          base,
          slug: variant.productSlug || colorSlug(groupSlug, variant),
        });
        record.groupSlug = groupSlug;
        return { action: "create", record, color: variant.slug };
      }
      const own = ownColorVariant(old);
      const stored = {
        name: own.name,
        slug: own.slug,
        hex: own.hex,
        images: own.images,
      };
      const desired = {
        productGroupId: groupId,
        baseProductName: old.baseProductName || base,
        groupSlug: old.groupSlug || groupSlug,
        colorVariants: [stored],
        defaultColor: own.slug,
        images: own.images,
        colors: [own.name],
        colorOptions: [{ name: own.name, hex: own.hex }],
      };
      // Uniform names are the former shared-name format. Divergent/custom names are left alone.
      if (uniform && !old.baseProductName) desired.name = colorName(base, own);
      const set = Object.fromEntries(
        Object.entries(desired).filter(
          ([field, value]) => !same(old[field], value),
        ),
      );
      return {
        action: Object.keys(set).length ? "update" : "unchanged",
        old,
        set,
        color: own.slug,
      };
    });
    if (operations.some((op) => op.action !== "unchanged"))
      work.push({ groupId, root, operations });
  }
  const reserved = new Set(all.map((p) => p.slug));
  for (const group of work)
    for (const op of group.operations)
      if (op.action === "create") {
        if (reserved.has(op.record.slug) || op.record.slug.length > 120)
          conflicts.push("Conflicting color URL: " + op.record.slug);
        reserved.add(op.record.slug);
      }
  const blockingIndexes = blockingLegacyIdIndexes(
    await inspectProductIdentityIndexes(Product.collection),
  ).map((i) => i.name);
  const productsToCreate = work.reduce(
    (n, g) => n + g.operations.filter((op) => op.action === "create").length,
    0,
  );
  if (apply) {
    if (conflicts.length)
      throw new Error("Resolve migration conflicts before applying");
    if (productsToCreate) await assertOptionalLegacyId(Product.collection);
    await Product.collection.createIndex(
      { productGroupId: 1, defaultColor: 1 },
      {
        unique: true,
        partialFilterExpression: { productGroupId: { $type: "objectId" } },
      },
    );
    for (const group of work)
      await withCatalogTransaction(
        async (session) => {
          const options = session ? { session } : {};
          for (const op of group.operations) {
            if (op.action === "create")
              await Product.create([op.record], options);
            if (op.action === "update") {
              const result = await Product.updateOne(
                {
                  _id: op.old._id,
                  updatedAt:
                    op.old.updatedAt ?? mongoose.trusted({ $exists: false }),
                },
                { $set: op.set },
                { ...options, runValidators: true },
              );
              if (!result.matchedCount)
                throw new Error(
                  "Product changed during migration; rerun the dry-run",
                );
            }
          }
        },
        group.operations.filter((op) => op.action !== "unchanged").length > 1,
      );
  }
  return {
    apply,
    groups: work.length,
    productsToCreate,
    productsToUpdate: work.reduce(
      (n, g) => n + g.operations.filter((op) => op.action === "update").length,
      0,
    ),
    existingProducts: all.length,
    projectedProducts: all.length + productsToCreate,
    conflicts,
    blockingIndexes,
    plans: work.map((g) => ({
      productGroupId: String(g.groupId),
      preservedProductId: String(g.root._id),
      stockQuantityPreserved: g.root.stockQuantity,
      colors: g.operations.map((op) => ({
        action: op.action,
        productId: op.old ? String(op.old._id) : null,
        color: op.color,
        name: op.record?.name || op.set?.name || op.old.name,
        slug: op.record?.slug || op.old.slug,
        stockQuantity: op.record?.stockQuantity ?? op.old.stockQuantity,
      })),
    })),
  };
}

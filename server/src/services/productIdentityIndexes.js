import { ApiError } from "../utils/apiResponse.js";
export const legacyIdIndexName = "legacy_product_id_unique";
export const legacyIdIndexOptions = {
  name: legacyIdIndexName,
  unique: true,
  partialFilterExpression: { id: { $type: "string" } },
};
export async function inspectProductIdentityIndexes(collection) {
  try {
    return await collection.listIndexes().toArray();
  } catch (error) {
    if (error.code === 26) return [];
    throw error;
  }
}
export const blockingLegacyIdIndexes = (indexes) =>
  indexes.filter(
    (index) =>
      index.unique &&
      Object.keys(index.key).length === 1 &&
      index.key.id === 1 &&
      !index.sparse &&
      !index.partialFilterExpression,
  );
export async function assertOptionalLegacyId(collection) {
  const blocking = blockingLegacyIdIndexes(
    await inspectProductIdentityIndexes(collection),
  );
  if (blocking.length) {
    const error = new ApiError(
      409,
      "The legacy product ID index must be updated before creating products without a custom ID. Run npm run products:migrate-identifiers to review the plan, then rerun with -- --apply. No product records need to change.",
    );
    error.code = "LEGACY_ID_INDEX_MIGRATION_REQUIRED";
    throw error;
  }
}
export async function migrateProductIdentityIndexes(
  collection,
  { apply = false } = {},
) {
  const before = await inspectProductIdentityIndexes(collection),
    blocking = blockingLegacyIdIndexes(before);
  const plan = {
    apply,
    blockingIndexes: blocking.map((i) => i.name),
    replacementIndex: legacyIdIndexName,
    recordsModified: 0,
  };
  if (!apply) return plan;
  // Build a unique replacement before retiring the old constraint. Never update records or _ids.
  const matching = before.find((i) => i.name === legacyIdIndexName);
  if (
    matching &&
    (!matching.unique ||
      JSON.stringify(matching.key) !== JSON.stringify({ id: 1 }) ||
      matching.partialFilterExpression?.id?.$type !== "string")
  )
    throw new Error(
      "Replacement index name is already used with unexpected options",
    );
  await collection.createIndex({ id: 1 }, legacyIdIndexOptions);
  for (const index of blocking) await collection.dropIndex(index.name);
  return { ...plan, migrated: true };
}

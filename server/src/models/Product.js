import { videoArrayField } from "../utils/videoFields.js";
import mongoose from "mongoose";
import { isMoneyValue, pricingIssue } from "../utils/pricing.js";
const requiredText = { type: String, required: true, trim: true };
const nonempty = {
  validator: (v) => Array.isArray(v) && v.length > 0,
  message: "Must contain at least one value",
};
const colorVariantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: {
      type: String,
      required: true,
      maxlength: 120,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    hex: { type: String, required: true, match: /^#[0-9a-fA-F]{6}$/ },
    productId: { type: String, match: /^[a-f0-9]{24}$/i },
    productSlug: {
      type: String,
      maxlength: 120,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    images: {
      type: [String],
      validate: {
        validator: (a) =>
          a.length >= 1 &&
          a.length <= 20 &&
          new Set(a).size === a.length &&
          a.every((url) =>
            /^\/images\/[a-z0-9-]+\.(svg|png|jpg|jpeg|webp)$/.test(url),
          ),
        message: "Each color needs 1–20 unique local image URLs",
      },
    },
  },
  { _id: false },
);
const schema = new mongoose.Schema(
  {
    id: { type: String, trim: true, match: /^MOD-\d{3,}$/ },
    productGroupId: { type: mongoose.Schema.Types.ObjectId },
    groupSlug: { type: String },
    baseProductName: { type: String, maxlength: 223 },
    creationKey: { type: String },
    creationFingerprint: { type: String, select: false },
    archivedAt: { type: Date },
    videos: videoArrayField(),
    name: requiredText,
    subtitle: { type: String, maxlength: 200 },
    slug: { ...requiredText, unique: true },
    description: requiredText,
    price: {
      type: Number,
      required: true,
      min: 0,
      max: 100000,
      validate: isMoneyValue,
    },
    currency: { type: String, enum: ["USD"], default: "USD" },
    discountEnabled: { type: Boolean, default: false },
    discountPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
      validate: Number.isFinite,
    },
    category: requiredText,
    collections: { type: [String], validate: nonempty },
    images: {
      type: [String],
      validate: [
        nonempty,
        {
          validator: (v) =>
            v.every((s) =>
              /^\/images\/[a-z0-9-]+\.(svg|webp|jpg|jpeg|png)$/.test(s),
            ),
          message: "Images must be local /images paths",
        },
      ],
    },
    modiweekDays: { type: [String], default: [] },
    colorVariants: {
      type: [colorVariantSchema],
      default: undefined,
      validate: {
        validator: (a) =>
          a === undefined ||
          (a.length >= 1 &&
            a.length <= 50 &&
            new Set(a.map((v) => v.slug)).size === a.length &&
            new Set(a.map((v) => v.name.toLowerCase())).size === a.length),
        message: "Use 1–50 unique colors and slugs",
      },
    },
    defaultColor: { type: String, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    colorOptions: {
      type: [{ _id: false, name: String, hex: String }],
      default: [],
    },
    colors: { type: [String], validate: nonempty },
    sizes: { type: [String], validate: nonempty },
    inStock: { type: Boolean, required: true },
    stockQuantity: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isSafeInteger,
    },
    // Read-only legacy compatibility data. New application writes omit this field.
    material: { type: String },
    careInstructions: requiredText,
    fitting: requiredText,
    productDetailsDescription: { type: String, maxlength: 5000 },
    productDetails: { type: [String], validate: nonempty },
    shippingAndReturns: requiredText,
    isBestSeller: { type: Boolean, default: false },
    isNew: { type: Boolean, default: false },
  },
  {
    id: false,
    timestamps: true,
    versionKey: false,
    collection: "products",
    bufferCommands: false,
    suppressReservedKeysWarning: true,
  },
);
schema.index(
  { id: 1 },
  {
    name: "legacy_product_id_unique",
    unique: true,
    partialFilterExpression: { id: { $type: "string" } },
  },
);
schema.index({ category: 1, price: 1 });
schema.index(
  { productGroupId: 1, defaultColor: 1 },
  {
    unique: true,
    partialFilterExpression: { productGroupId: { $type: "objectId" } },
  },
);
schema.index(
  { creationKey: 1 },
  {
    unique: true,
    partialFilterExpression: { creationKey: { $type: "string" } },
  },
);
schema.index({ collections: 1 });
schema.pre("validate", function () {
  const issue = pricingIssue(this);
  if (issue) this.invalidate(issue.field, issue.message);
  if (
    this.colorVariants?.length &&
    !this.colorVariants.some((v) => v.slug === this.defaultColor)
  )
    this.invalidate("defaultColor", "Choose an existing color variant");
  if (this.defaultColor && !this.colorVariants?.length)
    this.invalidate("defaultColor", "A default color requires color variants");
  if (this.inStock && this.stockQuantity === 0)
    this.invalidate("inStock", "inStock must reflect stockQuantity");
});
export default mongoose.model("Product", schema);

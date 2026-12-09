import { videoArrayField } from "../utils/videoFields.js";
import mongoose from "mongoose";
import { isMoneyValue, pricingIssue } from "../utils/pricing.js";
const schema = new mongoose.Schema(
  {
    videos: videoArrayField(),
    name: { type: String, required: true, trim: true, maxlength: 223 },
    subtitle: { type: String, default: "", maxlength: 200 },
    slug: {
      type: String,
      required: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      maxlength: 120,
      unique: true,
    },
    description: { type: String, required: true, maxlength: 5000 },
    images: { type: [String], default: [] },
    products: {
      type: [
        new mongoose.Schema(
          {
            productId: {
              type: mongoose.Schema.Types.ObjectId,
              ref: "Product",
              required: true,
            },
            quantity: {
              type: Number,
              default: 1,
              min: 1,
              max: 100,
              validate: Number.isSafeInteger,
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    price: { type: Number, required: true, validate: isMoneyValue },
    currency: { type: String, enum: ["USD"], default: "USD" },
    discountEnabled: { type: Boolean, default: false },
    discountPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
      validate: Number.isFinite,
    },
    isActive: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
    autoIndex: false,
    autoCreate: false,
  },
);
schema.index({ "products.productId": 1, isActive: 1 });
schema.index({ isActive: 1, createdAt: -1, _id: 1 });
schema.pre("validate", function () {
  const issue = pricingIssue(this);
  if (issue) this.invalidate(issue.field, issue.message);
  if (
    new Set(this.products.map((p) => String(p.productId))).size !==
    this.products.length
  )
    this.invalidate("products", "Duplicate products; use quantity instead");
  if (this.isActive && (this.products.length < 2 || !this.images.length))
    this.invalidate(
      "products",
      "Published bundles require two distinct products and an image",
    );
});
export default mongoose.model("Bundle", schema);

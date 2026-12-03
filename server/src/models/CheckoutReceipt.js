import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    key: { type: String, required: true },
    fingerprint: { type: String, required: true },
    result: { type: mongoose.Schema.Types.Mixed, required: true },
    snapshots: { type: [mongoose.Schema.Types.Mixed], required: true },
  },
  { timestamps: true, autoIndex: false, autoCreate: false },
);
schema.index({ userId: 1, key: 1 }, { unique: true });
export default mongoose.model("CheckoutReceipt", schema);

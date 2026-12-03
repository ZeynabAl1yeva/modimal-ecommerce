import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    version: { type: Number, required: true },
    context: {
      type: String,
      enum: ["development", "production"],
      required: true,
    },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    absoluteExpiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false, bufferCommands: false },
);
export default mongoose.model("AdminSession", schema);

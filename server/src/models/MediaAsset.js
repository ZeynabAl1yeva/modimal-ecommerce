import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    uploadBatchId: { type: String, select: false },
    filename: { type: String, required: true },
    originalFilename: { type: String, required: true },
    url: { type: String, required: true },
    mediaType: { type: String, enum: ["image", "video"], required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    width: Number,
    height: Number,
    duration: Number,
    codecs: [String],
    isPublished: { type: Boolean, default: false },
    status: { type: String, enum: ["ready", "deleting"], default: "ready" },
  },
  { timestamps: true, versionKey: false, autoCreate: false, autoIndex: false },
);
// The safe unique filename is also MongoDB's inherently unique _id. No index migration required.
export default mongoose.model("MediaAsset", schema);

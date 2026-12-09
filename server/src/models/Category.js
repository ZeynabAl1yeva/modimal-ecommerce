import { videoArrayField } from "../utils/videoFields.js";
import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    videos: videoArrayField(),
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: { type: String, required: true },
    image: String,
  },
  { versionKey: false, collection: "categories", bufferCommands: false },
);
export default mongoose.model("Category", schema);

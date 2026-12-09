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
    headerImage: String,
    items: {
      type: [
        {
          _id: false,
          name: { type: String, required: true },
          slug: { type: String, required: true },
          videos: videoArrayField(),
          image: String,
          headerImage: String,
        },
      ],
      default: [],
    },
  },
  { versionKey: false, collection: "collections", bufferCommands: false },
);
export default mongoose.model("Collection", schema);

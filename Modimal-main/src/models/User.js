import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    isActive: { type: Boolean, default: true },
    adminSessionVersion: { type: Number, default: 0, select: false },
    passwordHash: { type: String, required: true, select: false },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "users",
    bufferCommands: false,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.adminSessionVersion;
        return ret;
      },
    },
  },
);
schema.pre(["updateOne", "updateMany", "findOneAndUpdate"], function () {
  const update = this.getUpdate();
  if (update?.$set?.isActive === false || update?.isActive === false) {
    update.$inc ??= {};
    update.$inc.adminSessionVersion =
      (update.$inc.adminSessionVersion || 0) + 1;
  }
});
schema.pre("save", function () {
  if (!this.isNew && this.isModified("isActive") && this.isActive === false)
    this.$inc("adminSessionVersion", 1);
});
export default mongoose.model("User", schema);

import {
  readdir,
  stat,
  mkdir,
  writeFile,
  unlink,
  access,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import Product from "../models/Product.js";
import Bundle from "../models/Bundle.js";
import Category from "../models/Category.js";
import Collection from "../models/Collection.js";
import { ApiError } from "../utils/apiResponse.js";
const publicRoot = fileURLToPath(
  new URL("../../public/images/", import.meta.url),
);
export const mediaRoot = () =>
  process.env.NODE_ENV === "test" && process.env.TEST_MEDIA_ROOT
    ? process.env.TEST_MEDIA_ROOT
    : publicRoot;
const managed =
  /^upload-[a-z0-9-]{1,90}-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(png|jpg|jpeg|webp)$/;
export async function ensureImage(url) {
  if (!/^\/images\/[a-z0-9-]+\.(png|jpg|jpeg|webp|svg)$/.test(url))
    throw new ApiError(400, "Image must be an existing local /images URL");
  const name = url.slice(8);
  try {
    await access(join(managed.test(name) ? mediaRoot() : publicRoot, name));
  } catch {
    throw new ApiError(400, "Image file does not exist: " + name);
  }
}
export async function saveUploads(files, hint = "image") {
  if (!files?.length) throw new ApiError(400, "Choose at least one image");
  const buffers = [];
  for (const f of files) {
    try {
      // Decode and re-encode actual raster data, stripping metadata and appended payloads.
      const image = sharp(f.buffer, {
        limitInputPixels: 25000000,
        animated: false,
        failOn: "warning",
      });
      const meta = await image.metadata();
      if (
        !["png", "jpeg", "webp"].includes(meta.format) ||
        (meta.pages || 1) > 1
      )
        throw new Error();
      const ext =
        meta.format === "jpeg"
          ? /\.jpeg$/i.test(f.originalname)
            ? "jpeg"
            : "jpg"
          : meta.format;
      buffers.push({
        buffer: await image.rotate().toFormat(meta.format).toBuffer(),
        ext,
        width: meta.width,
        height: meta.height,
      });
    } catch {
      throw new ApiError(
        400,
        "Invalid raster image. Use a valid PNG, JPEG or WebP up to 25 megapixels",
      );
    }
  }
  await mkdir(mediaRoot(), { recursive: true });
  const saved = [];
  try {
    for (const b of buffers) {
      const slug =
        String(hint)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 70) || "image";
      const filename = "upload-" + slug + "-" + randomUUID() + "." + b.ext;
      await writeFile(join(mediaRoot(), filename), b.buffer, { flag: "wx" });
      saved.push({
        id: filename,
        filename,
        url: "/images/" + filename,
        size: b.buffer.length,
        width: b.width,
        height: b.height,
      });
    }
  } catch (e) {
    await Promise.all(
      saved.map((f) => unlink(join(mediaRoot(), f.filename)).catch(() => {})),
    );
    throw e;
  }
  return saved;
}
export async function isReferenced(url) {
  return Boolean(
    (await Bundle.exists({ images: url })) ||
    (await Product.exists({
      $or: [
        { images: url },
        { productImages: url },
        { "colorVariants.images": url },
      ],
    })) ||
    (await Category.exists({ image: url })) ||
    (await Collection.exists({
      $or: [
        { image: url },
        { headerImage: url },
        { "items.image": url },
        { "items.headerImage": url },
      ],
    })),
  );
}
export async function listMedia() {
  await mkdir(mediaRoot(), { recursive: true });
  const names = (await readdir(mediaRoot())).filter((n) => managed.test(n));
  return Promise.all(
    names.map(async (filename) => {
      const info = await stat(join(mediaRoot(), filename));
      const url = "/images/" + filename;
      return {
        id: filename,
        filename,
        url,
        size: info.size,
        createdAt: info.birthtime,
        referenced: await isReferenced(url),
      };
    }),
  );
}
export async function deleteMedia(id) {
  if (!managed.test(id))
    throw new ApiError(400, "Only managed upload filenames may be deleted");
  if (await isReferenced("/images/" + id))
    throw new ApiError(
      409,
      "Image is still referenced. Remove it from all records first",
    );
  try {
    await unlink(join(mediaRoot(), id));
  } catch (e) {
    if (e.code === "ENOENT") throw new ApiError(404, "Image not found");
    throw e;
  }
}

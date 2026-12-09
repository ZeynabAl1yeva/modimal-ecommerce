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
import mongoose from "mongoose";
import MediaAsset from "../models/MediaAsset.js";
import {
  videoFilename,
  videoRoot,
  originalFilename,
  assetDto,
} from "./videoService.js";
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
  const uploadBatchId = randomUUID();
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
        originalFilename: originalFilename(f.originalname),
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
        originalFilename: b.originalFilename,
        mediaType: "image",
        mimeType:
          b.ext === "jpg" || b.ext === "jpeg" ? "image/jpeg" : "image/" + b.ext,
        isPublished: true,
      });
    }
    await MediaAsset.insertMany(
      saved.map(({ id, ...record }) => ({ _id: id, uploadBatchId, ...record })),
    );
  } catch (e) {
    await MediaAsset.collection
      .deleteMany({ _id: { $in: saved.map((f) => f.id) }, uploadBatchId })
      .catch(() => {});
    await Promise.all(
      saved.map((f) => unlink(join(mediaRoot(), f.filename)).catch(() => {})),
    );
    throw e;
  }
  return saved;
}
export async function isReferenced(url) {
  return Boolean(
    (await Bundle.exists({ $or: [{ images: url }, { videos: url }] })) ||
    (await Product.exists({
      $or: [
        { images: url },
        { videos: url },
        { productImages: url },
        { "colorVariants.images": url },
      ],
    })) ||
    (await Category.exists({ $or: [{ image: url }, { videos: url }] })) ||
    (await Collection.exists({
      $or: [
        { image: url },
        { videos: url },
        { headerImage: url },
        { "items.image": url },
        { "items.videos": url },
        { "items.headerImage": url },
      ],
    })),
  );
}
export async function listMedia(type = "all") {
  const images = [];
  if (type !== "video") {
    await mkdir(mediaRoot(), { recursive: true });
    const names = (await readdir(mediaRoot())).filter((n) => managed.test(n));
    const records = await MediaAsset.find({
      _id: mongoose.trusted({ $in: names }),
    }).lean();
    const byName = new Map(records.map((record) => [record.filename, record]));
    for (const filename of names) {
      const info = await stat(join(mediaRoot(), filename)),
        url = "/images/" + filename,
        record = byName.get(filename);
      images.push({
        ...(record ? assetDto(record) : {}),
        id: filename,
        filename,
        url,
        size: info.size,
        createdAt: record?.createdAt || info.birthtime,
        originalFilename: record?.originalFilename || filename,
        mediaType: "image",
        mimeType:
          record?.mimeType ||
          (filename.endsWith("jpg") || filename.endsWith("jpeg")
            ? "image/jpeg"
            : "image/" + filename.split(".").pop()),
        isPublished: true,
        referenced: await isReferenced(url),
      });
    }
  }
  if (type === "image") return images;
  const videos = await MediaAsset.find({ mediaType: "video" }).lean();
  return [
    ...images,
    ...(await Promise.all(
      videos.map(async (asset) => ({
        ...assetDto(asset),
        referenced: await isReferenced(asset.url),
      })),
    )),
  ];
}
export async function publishMedia(id, body) {
  if (
    !body ||
    Object.keys(body).length !== 1 ||
    typeof body.isPublished !== "boolean"
  )
    throw new ApiError(400, "Supply only the isPublished boolean");
  const asset = await MediaAsset.findById(id);
  if (!asset || asset.mediaType !== "video" || asset.status !== "ready")
    throw new ApiError(404, "Video not found");
  if (!body.isPublished && (await isReferenced(asset.url)))
    throw new ApiError(
      409,
      "Video is in use. Remove it from every record before unpublishing",
    );
  asset.isPublished = body.isPublished;
  await asset.save();
  return assetDto(asset);
}
export async function deleteMedia(id) {
  if (!managed.test(id) && !videoFilename.test(id))
    throw new ApiError(400, "Only managed upload filenames may be deleted");
  const video = videoFilename.test(id),
    url = (video ? "/videos/" : "/images/") + id;
  if (await isReferenced(url))
    throw new ApiError(
      409,
      "Media is still referenced. Remove it from all records first (including archived records)",
    );
  const asset = await MediaAsset.findById(id);
  if (video && !asset) throw new ApiError(404, "Video not found");
  if (video) {
    asset.status = "deleting";
    await asset.save();
  }
  try {
    await unlink(join(video ? videoRoot() : mediaRoot(), id));
  } catch (error) {
    if (error.code !== "ENOENT") {
      if (video) {
        asset.status = "ready";
        await asset.save();
      }
      throw error;
    }
    if (!asset) throw new ApiError(404, "Media not found");
  }
  if (asset) await asset.deleteOne();
}

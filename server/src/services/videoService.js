import { constants } from "node:fs";
import { Worker } from "node:worker_threads";
import { mkdir, copyFile, unlink, lstat, realpath } from "node:fs/promises";
import { resolve, join, basename, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import MediaAsset from "../models/MediaAsset.js";
import { ApiError } from "../utils/apiResponse.js";
export const videoFilename =
  /^upload-[a-z0-9-]{1,90}-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.mp4$/;
const imageRoot = fileURLToPath(
  new URL("../../public/images", import.meta.url),
);
function insideImages(path) {
  const target = process.platform === "win32" ? path.toLowerCase() : path,
    image =
      process.platform === "win32"
        ? resolve(imageRoot).toLowerCase()
        : resolve(imageRoot);
  return target === image || target.startsWith(image + sep);
}
export const videoRoot = () => {
  const path =
    process.env.NODE_ENV === "test" && process.env.TEST_VIDEO_ROOT
      ? resolve(process.env.TEST_VIDEO_ROOT)
      : resolve(
          process.env.VIDEO_STORAGE_DIR ||
            fileURLToPath(new URL("../../storage/videos", import.meta.url)),
        );
  if (insideImages(path))
    throw new ApiError(
      500,
      "Video storage must be outside public image storage",
    );
  return path;
};
export async function ensureVideoStorage() {
  const root = videoRoot();
  await mkdir(root, { recursive: true });
  if (insideImages(await realpath(root)))
    throw new ApiError(
      500,
      "Video storage must be outside public image storage",
    );
  return root;
}
export function maxVideoBytes() {
  const mb = Number(process.env.MAX_VIDEO_SIZE_MB || 50);
  if (!Number.isInteger(mb) || mb < 1 || mb > 500)
    throw new ApiError(
      500,
      "MAX_VIDEO_SIZE_MB must be an integer from 1 to 500",
    );
  return mb * 1024 * 1024;
}
export function originalFilename(name) {
  const raw = String(name);
  if ([...raw].every((c) => c.charCodeAt(0) <= 255)) {
    const bytes = Buffer.from(raw, "latin1"),
      decoded = bytes.toString("utf8");
    if (!decoded.includes("\ufffd") && Buffer.from(decoded).equals(bytes))
      name = decoded;
  }
  return (
    basename(String(name).replaceAll("\\", "/"))
      .replace(/[\x00-\x1f\x7f]/g, "")
      .slice(0, 255) || "video.mp4"
  );
}
export const assetDto = (value) => {
  const p = typeof value.toObject === "function" ? value.toObject() : value;
  const { _id, __v, uploadBatchId, ...safe } = p;
  return {
    ...safe,
    id: String(_id),
    ...(p.mediaType === "video"
      ? { previewUrl: "/api/admin/uploads/" + p.filename + "/preview" }
      : {}),
  };
};
function inspectVideo(path) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./videoValidationWorker.js", import.meta.url),
      {
        workerData: { path },
        resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 },
        execArgv: process.execArgv.filter(
          (arg) => !arg.startsWith("--input-type"),
        ),
      },
    );
    let finished = false;
    const timer = setTimeout(() => {
      void finish(
        null,
        new ApiError(400, "MP4 validation exceeded its processing limit"),
      );
    }, 20000);
    async function finish(data, error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      await worker.terminate().catch(() => {});
      error ? reject(error) : resolve(data);
    }
    worker.once("message", (message) => {
      void finish(
        message.data,
        message.error ? new ApiError(400, message.error) : null,
      );
    });
    worker.once("error", () => {
      void finish(
        null,
        new ApiError(400, "Invalid or overly complex MP4 file"),
      );
    });
    worker.once("exit", () => {
      if (!finished)
        void finish(
          null,
          new ApiError(400, "MP4 validation could not complete"),
        );
    });
  });
}
export async function ensureVideo(url) {
  if (
    typeof url !== "string" ||
    !url.startsWith("/videos/") ||
    !videoFilename.test(url.slice(8))
  )
    throw new ApiError(400, "Choose a managed /videos MP4 URL");
  const record = await MediaAsset.findOne({
    _id: url.slice(8),
    mediaType: "video",
    status: "ready",
    isPublished: true,
  }).lean();
  if (!record || record.filename !== url.slice(8))
    throw new ApiError(
      400,
      "Video must exist and be published for storefront use",
    );
  try {
    const file = await lstat(join(videoRoot(), record.filename));
    if (!file.isFile() || file.isSymbolicLink() || file.size !== record.size)
      throw new Error();
  } catch {
    throw new ApiError(400, "Video file is missing or has changed");
  }
}
export async function saveVideoUploads(
  files,
  hint = "video",
  published = "false",
  cancelled = () => false,
) {
  if (!files?.length) throw new ApiError(400, "Choose at least one MP4 video");
  const uploadBatchId = randomUUID();
  const records = [],
    moved = [];
  try {
    if (!["true", "false"].includes(published))
      throw new ApiError(400, "isPublished must be true or false");
    for (const file of files) {
      if (cancelled()) throw new ApiError(400, "Upload cancelled");
      if (file.size > maxVideoBytes())
        throw new ApiError(413, "Video exceeds the configured maximum size");
      const metadata = await inspectVideo(file.path);
      const slug =
        String(hint)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 70) || "video";
      const filename = `upload-${slug}-${randomUUID()}.mp4`;
      records.push({
        _id: filename,
        uploadBatchId,
        filename,
        originalFilename: originalFilename(file.originalname),
        url: "/videos/" + filename,
        mediaType: "video",
        mimeType: "video/mp4",
        size: file.size,
        isPublished: published === "true",
        status: "ready",
        ...metadata,
      });
    }
    if (cancelled()) throw new ApiError(400, "Upload cancelled");
    await ensureVideoStorage();
    for (const [index, file] of files.entries()) {
      const target = join(videoRoot(), records[index].filename);
      await copyFile(file.path, target, constants.COPYFILE_EXCL);
      moved.push(target);
    }
    return (await MediaAsset.insertMany(records)).map(assetDto);
  } catch (error) {
    await MediaAsset.collection
      .deleteMany({ _id: { $in: records.map((r) => r._id) }, uploadBatchId })
      .catch(() => {});
    await Promise.all(moved.map((path) => unlink(path).catch(() => {})));
    throw error;
  } finally {
    await Promise.all(files.map((file) => unlink(file.path).catch(() => {})));
  }
}

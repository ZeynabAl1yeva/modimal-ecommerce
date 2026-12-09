import multer from "multer";
import { mkdir, unlink } from "node:fs/promises";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  videoRoot,
  maxVideoBytes,
  ensureVideoStorage,
} from "../services/videoService.js";
import { ApiError } from "../utils/apiResponse.js";
export default function videoUpload(req, res, next) {
  const limit = maxVideoBytes();
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        const tmp = join(videoRoot(), ".tmp");
        ensureVideoStorage()
          .then(() => mkdir(tmp, { recursive: true }))
          .then(() => cb(null, tmp), cb);
      },
      filename: (_req, _file, cb) => cb(null, randomUUID() + ".part"),
    }),
    fileFilter: (_req, file, cb) =>
      extname(file.originalname).toLowerCase() === ".mp4" &&
      file.mimetype === "video/mp4"
        ? cb(null, true)
        : cb(new ApiError(400, "Use an .mp4 file with MIME type video/mp4")),
    limits: { fileSize: limit, files: 4, fields: 2, fieldSize: 120, parts: 6 },
  }).array("videos", 4);
  upload(req, res, (error) => {
    if (
      !error &&
      req.body?.hint !== undefined &&
      typeof req.body.hint !== "string"
    )
      error = new ApiError(400, "hint must be a string");
    if (
      !error &&
      Object.keys(req.body || {}).some(
        (key) => !["hint", "isPublished"].includes(key),
      )
    )
      error = new ApiError(400, "Unknown video upload field");
    if (!error) return next();
    Promise.all(
      (req.files || []).map((file) => unlink(file.path).catch(() => {})),
    ).then(() =>
      next(
        error.code === "LIMIT_FILE_SIZE"
          ? new ApiError(
              413,
              `Each video must be no larger than ${limit / 1024 / 1024} MB`,
            )
          : error.name === "MulterError"
            ? new ApiError(
                400,
                "Invalid video upload: use field videos, up to 4 files, hint and isPublished",
              )
            : error,
      ),
    );
  });
}

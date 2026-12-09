import { lstat } from "node:fs/promises";
import { join } from "node:path";
import MediaAsset from "../models/MediaAsset.js";
import { videoRoot, videoFilename } from "./videoService.js";
import { ApiError } from "../utils/apiResponse.js";
export const serveVideo =
  (admin = false) =>
  async (req, res, next) => {
    if (!videoFilename.test(req.params.filename || req.params.id))
      throw new ApiError(404, "Video not found");
    const asset = await MediaAsset.findOne({
      _id: req.params.filename || req.params.id,
      mediaType: "video",
      status: "ready",
      ...(admin ? {} : { isPublished: true }),
    }).lean();
    if (!asset || asset.filename !== (req.params.filename || req.params.id))
      throw new ApiError(404, "Video not found");
    let file;
    try {
      file = await lstat(join(videoRoot(), asset.filename));
    } catch {
      throw new ApiError(404, "Video not found");
    }
    if (!file.isFile() || file.isSymbolicLink() || file.size !== asset.size)
      throw new ApiError(404, "Video not found");
    res.set({
      "Accept-Ranges": "bytes",
      "Cache-Control": admin
        ? "private, no-store"
        : "public, max-age=0, must-revalidate",
      "Content-Type": "video/mp4",
      "Content-Disposition": `inline; filename="${asset.filename}"`,
    });
    const range = req.get("range");
    if (range !== undefined) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      const bad =
        !match ||
        (!match[1] && !match[2]) ||
        (match[1] &&
          (BigInt(match[1]) >= BigInt(asset.size) ||
            (match[2] && BigInt(match[1]) > BigInt(match[2])))) ||
        (!match[1] && BigInt(match[2]) === 0n);
      if (bad)
        return res
          .status(416)
          .set("Content-Range", `bytes */${asset.size}`)
          .end();
    }
    return res.sendFile(
      asset.filename,
      {
        root: videoRoot(),
        dotfiles: "deny",
        acceptRanges: true,
        cacheControl: false,
      },
      (error) => {
        if (!error) return;
        if (error.code === "ENOENT")
          return next(new ApiError(404, "Video not found"));
        if (!res.headersSent) next(error);
      },
    );
  };

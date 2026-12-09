import { serveVideo } from "../services/videoDelivery.js";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import {
  adminLogin,
  adminMe,
  adminLogout,
} from "../controllers/adminAuthController.js";
import {
  adminOrigin,
  requireAdmin,
  csrf,
} from "../middleware/adminMiddleware.js";
import * as catalog from "../controllers/adminCatalogController.js";
import * as bundles from "../controllers/bundleController.js";
import videoUpload from "../middleware/videoUpload.js";
import { saveVideoUploads, maxVideoBytes } from "../services/videoService.js";
import { publishMedia } from "../services/mediaService.js";
import { catalogWrite } from "../services/catalogLock.js";
import { saveUploads, deleteMedia } from "../services/mediaService.js";
import { ok, ApiError } from "../utils/apiResponse.js";
const router = Router();
router.use(adminOrigin);
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many administrator login attempts; try again later",
  },
});
router.post(
  "/auth/login",
  loginLimit,
  (req, res, next) => {
    if (req.get("x-admin-request") !== "modimal-dashboard")
      return res
        .status(403)
        .json({ success: false, message: "Admin request header is required" });
    next();
  },
  adminLogin,
);
router.use(requireAdmin, csrf);
router.get("/auth/me", adminMe);
router.post("/auth/logout", adminLogout);
const write = (fn) => (req, res, next) =>
  catalogWrite(() => fn(req, res)).catch(next);
router.get("/dashboard/stats", catalog.dashboard);
router.get("/bundles", bundles.list(true));
router.get("/bundles/:id", bundles.details(true));
router.post("/bundles", write(bundles.create));
router.patch("/bundles/:id", write(bundles.update));
router.delete("/bundles/:id", write(bundles.remove));
router.get("/products", catalog.getProducts);
router.get("/products/:id", catalog.getProduct);
router.post("/products", write(catalog.createProduct));
router.patch("/products/:id", write(catalog.updateProduct));
router.delete("/products/:id", write(catalog.deleteProduct));
router.post("/products/:id/duplicate", write(catalog.duplicateProduct));
router.post("/products/:id/colors", write(catalog.addProductColor));
for (const kind of ["categories", "collections"]) {
  const c = catalog.taxonomy(kind);
  router.get("/" + kind, c.list);
  router.post("/" + kind, write(c.create));
  router.patch("/" + kind + "/:id", write(c.update));
  router.delete("/" + kind + "/:id", write(c.remove));
}
router.get("/users", catalog.users);
router.get("/uploads/:id/preview", serveVideo(true));
router.get("/uploads/config", (_req, res) =>
  ok(res, {
    maxVideoSizeMB: maxVideoBytes() / 1024 / 1024,
    maxVideoFiles: 4,
    maxImageSizeMB: 5,
    supportedVideoMimeTypes: ["video/mp4"],
    supportedCodecs: ["H.264", "AAC-LC"],
  }),
);
router.post(
  "/uploads/videos",
  videoUpload,
  write(async (req, res) => {
    return ok(
      res,
      await saveVideoUploads(
        req.files,
        req.body?.hint,
        req.body?.isPublished ?? "false",
        () => req.aborted || res.destroyed,
      ),
      201,
    );
  }),
);
router.patch(
  "/uploads/:id",
  write(async (req, res) =>
    ok(res, await publishMedia(req.params.id, req.body)),
  ),
);
router.get("/uploads", catalog.media);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 8,
    fields: 1,
    fieldSize: 120,
    parts: 9,
  },
});
router.post(
  "/uploads",
  upload.array("images", 8),
  write(async (req, res) =>
    ok(res, await saveUploads(req.files, req.body?.hint), 201),
  ),
);
router.delete(
  "/uploads/:id",
  write(async (req, res) => {
    await deleteMedia(req.params.id);
    return ok(res, { message: "Image deleted" });
  }),
);
export default router;

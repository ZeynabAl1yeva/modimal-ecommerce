import { Router } from "express";
import { list, details } from "../controllers/bundleController.js";
const router = Router();
router.get("/", list(false));
router.get("/slug/:slug", details(false));
router.get("/:id", details(false));
export default router;

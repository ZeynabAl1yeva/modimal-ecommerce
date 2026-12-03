import { Router } from "express";
import { getAll, getOne } from "../controllers/categoryController.js";
const router = Router();
router.get("/", getAll);
router.get("/:category", getOne);
export default router;

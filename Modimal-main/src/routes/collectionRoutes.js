import { Router } from "express";
import { getAll, getOne } from "../controllers/collectionController.js";
const router = Router();
router.get("/", getAll);
router.get("/:collection", getOne);
export default router;

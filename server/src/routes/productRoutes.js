import { Router } from "express";
import {
  getProducts,
  getProduct,
  getFilters,
} from "../controllers/productController.js";
const router = Router();
router.get("/", getProducts);
router.get("/filters", getFilters);
router.get("/slug/:slug", getProduct);
router.get("/:id", getProduct);
export default router;

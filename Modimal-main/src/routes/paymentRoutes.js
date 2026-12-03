import { Router } from "express";
import { checkout } from "../controllers/paymentController.js";
import authenticate from "../middleware/authMiddleware.js";
const router = Router();
router.post("/checkout", authenticate, checkout);
export default router;

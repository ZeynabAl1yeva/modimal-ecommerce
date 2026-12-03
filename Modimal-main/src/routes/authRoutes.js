import { Router } from "express";
import rateLimit from "express-rate-limit";
import { register, login, me } from "../controllers/authController.js";
import authenticate from "../middleware/authMiddleware.js";
const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts; try again later",
  },
});
router.post("/register", limiter, register);
router.post("/login", limiter, login);
router.get("/me", authenticate, me);
export default router;

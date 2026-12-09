import { Router } from "express";
import { serveVideo } from "../services/videoDelivery.js";
const router = Router();
router.get("/:filename", serveVideo());
export default router;

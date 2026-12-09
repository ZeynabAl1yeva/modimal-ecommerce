import requestIdentity from "./middleware/requestMiddleware.js";
import requireDatabase from "./middleware/databaseMiddleware.js";
import { checkDatabaseReady } from "./config/database.js";
import cookieParser from "cookie-parser";
import adminRoutes from "./routes/adminRoutes.js";
import { mediaRoot } from "./services/mediaService.js";
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ApiError } from "./utils/apiResponse.js";
import productRoutes from "./routes/productRoutes.js";
import videoRoutes from "./routes/videoRoutes.js";
import bundleRoutes from "./routes/bundleRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import collectionRoutes from "./routes/collectionRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import notFound from "./middleware/notFoundMiddleware.js";
import errorHandler from "./middleware/errorMiddleware.js";
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  app.use(requestIdentity);
  app.use(helmet());
  app.use(cookieParser());
  const origins = (process.env.CLIENT_URL || "http://localhost:5500")
    .split(",")
    .map((s) => s.trim());
  const adminOrigins = (
    process.env.ADMIN_ORIGIN || "http://localhost:5173,http://localhost:5000"
  )
    .split(",")
    .map((s) => s.trim());
  app.use(
    cors({
      credentials: true,
      exposedHeaders: [
        "X-Request-ID",
        "Retry-After",
        "Content-Range",
        "Accept-Ranges",
        "Content-Length",
      ],
      origin(origin, cb) {
        if (
          !origin ||
          origins.includes(origin) ||
          adminOrigins.includes(origin)
        )
          cb(null, true);
        else cb(new ApiError(403, "Origin is not allowed"));
      },
    }),
  );
  app.use(express.json({ limit: "256kb" }));
  app.use(
    "/images",
    helmet.crossOriginResourcePolicy({ policy: "cross-origin" }),
    express.static(
      fileURLToPath(new URL("../public/images/", import.meta.url)),
      { dotfiles: "deny", fallthrough: true },
    ),
  );
  if (process.env.NODE_ENV === "test" && process.env.TEST_MEDIA_ROOT)
    app.use("/images", express.static(mediaRoot()));
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(
      YAML.parse(
        readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8"),
      ),
    ),
  );
  app.use(
    "/videos",
    requireDatabase,
    helmet.crossOriginResourcePolicy({ policy: "cross-origin" }),
    videoRoutes,
  );
  app.get("/api/health", (_req, res) =>
    res.json({ success: true, data: { status: "ok" } }),
  );
  app.get("/api/ready", async (_req, res) => {
    await checkDatabaseReady({ force: true });
    res.json({
      success: true,
      data: { status: "ready", database: "connected" },
    });
  });
  for (const path of [
    "/api/admin",
    "/api/products",
    "/api/bundles",
    "/api/categories",
    "/api/collections",
    "/api/auth",
    "/api/payment",
  ])
    app.use(path, requireDatabase);
  app.use("/api/admin", adminRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/bundles", bundleRoutes);
  app.use("/api/categories", categoryRoutes);
  app.use("/api/collections", collectionRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/payment", paymentRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
export default createApp;

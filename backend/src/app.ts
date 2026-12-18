import cors from "cors";
import express, { Router } from "express";
import type { Firestore } from "firebase-admin/firestore";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorBody, sendSuccess } from "./http/responses.js";
import {
  createAuthenticate,
  getAuthContext,
  type TokenVerifier,
} from "./middleware/authenticate.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createRequireAdmin } from "./middleware/require-admin.js";
import {
  createDepartureCitiesCrmRouter,
  createDepartureCitiesPublicRouter,
} from "./modules/departure-cities/departure-cities.routes.js";
import { createDepartureCitiesService } from "./modules/departure-cities/departure-cities.service.js";
import {
  createDestinationsCrmRouter,
  createDestinationsPublicRouter,
} from "./modules/destinations/destinations.routes.js";
import { createDestinationsService } from "./modules/destinations/destinations.service.js";
import {
  createEnquiriesCrmRouter,
  createEnquiriesPublicRouter,
} from "./modules/enquiries/enquiries.routes.js";
import { createEnquiriesService } from "./modules/enquiries/enquiries.service.js";
import {
  createFormSettingsCrmRouter,
  createFormSettingsPublicRouter,
} from "./modules/form-settings/form-settings.routes.js";
import { createFormSettingsService } from "./modules/form-settings/form-settings.service.js";
import {
  createMediaCrmRouter,
  createMediaPublicRouter,
} from "./modules/media/media.routes.js";
import { createMediaService } from "./modules/media/media.service.js";
import {
  createPackagesCrmRouter,
  createPackagesPublicRouter,
} from "./modules/packages/packages.routes.js";
import { createPackagesService } from "./modules/packages/packages.service.js";
import { createAdminsService } from "./services/admins.service.js";
import type { MediaObjectStorage } from "./services/media-storage.js";

export type AppDependencies = {
  db: Firestore;
  /** Verifies a Firebase ID token and resolves the caller identity. */
  verifyToken: TokenVerifier;
  /** Public base URL used to resolve media object keys into URLs. */
  r2PublicBaseUrl?: string | null;
  /** Cloudflare R2 adapter used by the CRM upload/delete flow. */
  mediaStorage?: MediaObjectStorage | null;
};

export function createApp({
  db,
  verifyToken,
  r2PublicBaseUrl = null,
  mediaStorage = null,
}: AppDependencies): express.Express {
  const app = express();

  app.use(helmet());

  app.use(
    cors({
      // Origins outside the configured list receive no CORS headers.
      origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
    }),
  );

  const enquiriesService = createEnquiriesService(db);

  // Public enquiry submissions use their own smaller JSON parser and rate limit, so
  // this router is mounted before the app-wide JSON parser.
  app.use(
    "/api/enquiries",
    createEnquiriesPublicRouter(enquiriesService, { rateLimit: env.enquiryRateLimit }),
  );

  app.use(express.json());

  // Basic API health check
  app.get("/api/health", (_req, res) => {
    res.json({ success: true, message: "API is healthy" });
  });

  // Firebase Firestore connection check
  app.get("/api/health/firebase", async (_req, res, next) => {
    try {
      await db.doc("_system/connection-check").get();

      res.json({
        success: true,
        message: "Firebase Firestore connected successfully",
        projectId: process.env.FIREBASE_PROJECT_ID,
      });
    } catch (error) {
      next(error);
    }
  });

  const destinationsService = createDestinationsService(db);
  const packagesService = createPackagesService(db);
  const departureCitiesService = createDepartureCitiesService(db);
  const mediaService = createMediaService(db, {
    publicBaseUrl: r2PublicBaseUrl,
    storage: mediaStorage,
  });
  const formSettingsService = createFormSettingsService(db);

  // Public website API: read-only, published content only.
  app.use("/api/destinations", createDestinationsPublicRouter(destinationsService));
  app.use("/api/packages", createPackagesPublicRouter(packagesService));
  app.use(
    "/api/departure-cities",
    createDepartureCitiesPublicRouter(departureCitiesService),
  );
  app.use("/api/media", createMediaPublicRouter(mediaService));
  app.use("/api/form-settings", createFormSettingsPublicRouter(formSettingsService));

  // CRM API: every request requires a verified Firebase ID token and admin access.
  const authenticate = createAuthenticate(verifyToken);
  const adminsService = createAdminsService(db);
  const requireAdmin = createRequireAdmin((uid) => adminsService.isAdmin(uid));

  const crmRouter = Router();
  crmRouter.use(authenticate, requireAdmin);
  crmRouter.get("/me", (req, res) => {
    sendSuccess(res, getAuthContext(req));
  });
  crmRouter.use("/destinations", createDestinationsCrmRouter(destinationsService));
  crmRouter.use("/packages", createPackagesCrmRouter(packagesService));
  crmRouter.use("/departure-cities", createDepartureCitiesCrmRouter(departureCitiesService));
  crmRouter.use("/media", createMediaCrmRouter(mediaService));
  crmRouter.use("/enquiries", createEnquiriesCrmRouter(enquiriesService));
  crmRouter.use("/form-settings", createFormSettingsCrmRouter(formSettingsService));
  app.use("/api/crm", crmRouter);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json(errorBody("NOT_FOUND", "Route not found"));
  });

  // Central error handler
  app.use(errorHandler);

  return app;
}

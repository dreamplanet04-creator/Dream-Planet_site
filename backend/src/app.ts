import cors from "cors";
import express, { Router } from "express";
import type { Firestore } from "firebase-admin/firestore";
import helmet from "helmet";
import { env } from "./config/env.js";
import { createDocsRouter } from "./docs/docs.routes.js";
import { errorBody, sendSuccess } from "./http/responses.js";
import {
  createAuthenticate,
  getAuthContext,
  type TokenVerifier,
} from "./middleware/authenticate.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createOptionalAuthenticate } from "./middleware/optional-authenticate.js";
import { createRequireAdmin } from "./middleware/require-admin.js";
import {
  createAnalyticsCrmRouter,
  createAnalyticsPublicRouter,
} from "./modules/analytics/analytics.routes.js";
import { createAnalyticsService } from "./modules/analytics/analytics.service.js";
import { createConfirmedClientsCrmRouter } from "./modules/confirmed-clients/confirmed-clients.routes.js";
import { createConfirmedClientsService } from "./modules/confirmed-clients/confirmed-clients.service.js";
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
import { createPaymentsCrmRouter } from "./modules/payments/payments.routes.js";
import { createPaymentsService } from "./modules/payments/payments.service.js";
import { createReportsCrmRouter } from "./modules/reports/reports.routes.js";
import { createReportsService } from "./modules/reports/reports.service.js";
import {
  createReviewsCrmRouter,
  createReviewsPublicRouter,
} from "./modules/reviews/reviews.routes.js";
import { createReviewsService } from "./modules/reviews/reviews.service.js";
import { createSalesCrmRouter } from "./modules/sales/sales.routes.js";
import { createSalesService } from "./modules/sales/sales.service.js";
import {
  createSettingsCrmRouter,
  createSettingsPublicRouter,
} from "./modules/settings/settings.routes.js";
import { createSettingsService } from "./modules/settings/settings.service.js";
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
  const analyticsService = createAnalyticsService(db);
  const mediaService = createMediaService(db, {
    publicBaseUrl: r2PublicBaseUrl,
    storage: mediaStorage,
  });
  const reviewsService = createReviewsService(db);
  const authenticate = createAuthenticate(verifyToken);

  // Website enquiry submissions require a verified Firebase ID token. They use
  // their own smaller JSON parser and rate limit, so this router is mounted before
  // the app-wide JSON parser.
  app.use(
    "/api/enquiries",
    createEnquiriesPublicRouter(enquiriesService, {
      authenticate,
      rateLimit: env.enquiryRateLimit,
    }),
  );

  // Public visitor analytics ingestion uses the same pre-parser treatment: its own
  // small body limit, its own body-error messages and a dedicated per-IP rate
  // limit. Identity is optional here: a valid Firebase ID token attributes the
  // event to that traveller, while anonymous visitors are recorded as-is.
  app.use(
    "/api/analytics",
    createAnalyticsPublicRouter(analyticsService, {
      authenticate: createOptionalAuthenticate(verifyToken),
      rateLimit: env.analyticsRateLimit,
    }),
  );

  // Public reviews: published reads stay open, while visitor submissions and review
  // photo uploads require a verified Firebase ID token. The write routes carry their
  // own body limits and rate limits, so the router is mounted before the app-wide
  // JSON parser as well.
  app.use(
    "/api/reviews",
    createReviewsPublicRouter(reviewsService, {
      authenticate,
      mediaService,
      rateLimit: env.reviewRateLimit,
      imageRateLimit: env.reviewImageRateLimit,
    }),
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
  const formSettingsService = createFormSettingsService(db);
  const settingsService = createSettingsService(db);
  const salesService = createSalesService(db);
  const paymentsService = createPaymentsService(db);
  const confirmedClientsService = createConfirmedClientsService(db);
  const reportsService = createReportsService(db);

  // Public website API: read-only, published content only.
  app.use("/api/destinations", createDestinationsPublicRouter(destinationsService));
  app.use("/api/packages", createPackagesPublicRouter(packagesService));
  app.use(
    "/api/departure-cities",
    createDepartureCitiesPublicRouter(departureCitiesService),
  );
  app.use("/api/media", createMediaPublicRouter(mediaService));
  app.use("/api/form-settings", createFormSettingsPublicRouter(formSettingsService));
  app.use("/api/settings", createSettingsPublicRouter(settingsService));

  // CRM API: every request requires a verified Firebase ID token and admin access.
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
  crmRouter.use("/reviews", createReviewsCrmRouter(reviewsService));
  crmRouter.use("/sales", createSalesCrmRouter(salesService));
  crmRouter.use("/payments", createPaymentsCrmRouter(paymentsService));
  crmRouter.use(
    "/confirmed-clients",
    createConfirmedClientsCrmRouter(confirmedClientsService),
  );
  crmRouter.use("/form-settings", createFormSettingsCrmRouter(formSettingsService));
  crmRouter.use("/settings", createSettingsCrmRouter(settingsService));
  crmRouter.use("/analytics", createAnalyticsCrmRouter(analyticsService));
  crmRouter.use("/reports", createReportsCrmRouter(reportsService));
  app.use("/api/crm", crmRouter);

  // API reference: the generated OpenAPI document and its Swagger UI page.
  app.use(createDocsRouter());

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json(errorBody("NOT_FOUND", "Route not found"));
  });

  // Central error handler
  app.use(errorHandler);

  return app;
}

import { Router } from "express";
import { createReportsController } from "./reports.controller.js";
import type { ReportsService } from "./reports.service.js";

/**
 * Read-only CRM reporting endpoints. Mounted behind authentication and admin
 * authorization; reports summarise customer money records, so there is
 * deliberately no public router.
 */
export function createReportsCrmRouter(service: ReportsService): Router {
  const controller = createReportsController(service);
  const router = Router();

  router.get("/", controller.getReport);

  return router;
}

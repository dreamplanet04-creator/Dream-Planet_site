import { Router } from "express";
import { createSettingsController } from "./settings.controller.js";
import type { SettingsService } from "./settings.service.js";

/** Public, read-only endpoint. Returns the four content groups without admin metadata. */
export function createSettingsPublicRouter(service: SettingsService): Router {
  const controller = createSettingsController(service);
  const router = Router();

  router.get("/", controller.getPublic);

  return router;
}

/**
 * CRM endpoints. Mounted behind authentication and admin authorization.
 * The settings live in a single document, so there is no collection route:
 * read the document, patch any subset of groups, or restore the defaults.
 */
export function createSettingsCrmRouter(service: SettingsService): Router {
  const controller = createSettingsController(service);
  const router = Router();

  router.get("/", controller.getOne);
  router.patch("/", controller.update);
  router.post("/restore-defaults", controller.restoreDefaults);

  return router;
}

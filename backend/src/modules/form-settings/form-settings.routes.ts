import { Router } from "express";
import { createFormSettingsController } from "./form-settings.controller.js";
import type { FormSettingsService } from "./form-settings.service.js";

/** Public, read-only endpoints. Only active forms are returned, without admin metadata. */
export function createFormSettingsPublicRouter(service: FormSettingsService): Router {
  const controller = createFormSettingsController(service);
  const router = Router();

  router.get("/", controller.listPublic);
  router.get("/:id", controller.getPublic);

  return router;
}

/**
 * CRM endpoints. Mounted behind authentication and admin authorization.
 * Deleting a form is intentionally not offered: forms are deactivated instead so
 * enquiries for that type keep their validation configuration and history.
 */
export function createFormSettingsCrmRouter(service: FormSettingsService): Router {
  const controller = createFormSettingsController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);

  return router;
}

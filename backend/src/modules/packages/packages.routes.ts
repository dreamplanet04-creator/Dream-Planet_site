import { Router } from "express";
import { createPackagesController } from "./packages.controller.js";
import type { PackagesService } from "./packages.service.js";

/** Public, read-only endpoints. Only published content is returned. */
export function createPackagesPublicRouter(service: PackagesService): Router {
  const controller = createPackagesController(service);
  const router = Router();

  router.get("/", controller.listPublic);
  router.get("/:slug", controller.getPublic);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createPackagesCrmRouter(service: PackagesService): Router {
  const controller = createPackagesController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:slug", controller.getOne);
  router.patch("/:slug", controller.update);
  router.delete("/:slug", controller.remove);

  return router;
}

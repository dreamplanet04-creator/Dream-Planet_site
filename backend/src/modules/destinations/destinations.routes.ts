import { Router } from "express";
import { createDestinationsController } from "./destinations.controller.js";
import type { DestinationsService } from "./destinations.service.js";

/** Public, read-only endpoints. Only published content is returned. */
export function createDestinationsPublicRouter(service: DestinationsService): Router {
  const controller = createDestinationsController(service);
  const router = Router();

  router.get("/", controller.listPublic);
  router.get("/:slug", controller.getPublic);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createDestinationsCrmRouter(service: DestinationsService): Router {
  const controller = createDestinationsController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:slug", controller.getOne);
  router.patch("/:slug", controller.update);
  router.delete("/:slug", controller.remove);

  return router;
}

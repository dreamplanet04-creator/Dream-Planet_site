import { Router } from "express";
import { createDepartureCitiesController } from "./departure-cities.controller.js";
import type { DepartureCitiesService } from "./departure-cities.service.js";

/** Public, read-only endpoints. Only published content is returned. */
export function createDepartureCitiesPublicRouter(
  service: DepartureCitiesService,
): Router {
  const controller = createDepartureCitiesController(service);
  const router = Router();

  router.get("/", controller.listPublic);
  router.get("/:slug", controller.getPublic);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createDepartureCitiesCrmRouter(service: DepartureCitiesService): Router {
  const controller = createDepartureCitiesController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:slug", controller.getOne);
  router.patch("/:slug", controller.update);
  router.delete("/:slug", controller.remove);

  return router;
}

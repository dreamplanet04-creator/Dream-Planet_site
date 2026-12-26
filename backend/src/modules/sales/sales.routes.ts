import { Router } from "express";
import { createSalesController } from "./sales.controller.js";
import type { SalesService } from "./sales.service.js";

/**
 * CRM endpoints. Mounted behind authentication and admin authorization.
 * Sales are internal business records, so there is deliberately no public router.
 */
export function createSalesCrmRouter(service: SalesService): Router {
  const controller = createSalesController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);

  return router;
}

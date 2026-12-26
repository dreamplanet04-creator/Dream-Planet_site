import { Router } from "express";
import { createPaymentsController } from "./payments.controller.js";
import type { PaymentsService } from "./payments.service.js";

/**
 * CRM endpoints. Mounted behind authentication and admin authorization.
 * Payments are internal financial records, so there is deliberately no public router.
 */
export function createPaymentsCrmRouter(service: PaymentsService): Router {
  const controller = createPaymentsController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);

  return router;
}

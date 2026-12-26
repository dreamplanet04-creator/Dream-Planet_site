import { Router } from "express";
import { createConfirmedClientsController } from "./confirmed-clients.controller.js";
import type { ConfirmedClientsService } from "./confirmed-clients.service.js";

/**
 * CRM endpoints. Mounted behind authentication and admin authorization.
 * Confirmed clients hold customer and payment details, so there is deliberately
 * no public router.
 */
export function createConfirmedClientsCrmRouter(service: ConfirmedClientsService): Router {
  const controller = createConfirmedClientsController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  router.get("/:id", controller.getOne);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);

  return router;
}

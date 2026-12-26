import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import {
  createPaymentSchema,
  paymentParamsSchema,
  updatePaymentSchema,
} from "./payments.schemas.js";
import type { PaymentsService } from "./payments.service.js";

export function createPaymentsController(service: PaymentsService) {
  return {
    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(paymentParamsSchema, req);
      sendSuccess(res, await service.getById(id));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createPaymentSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(paymentParamsSchema, req);
      const input = parseBody(updatePaymentSchema, req);
      sendSuccess(res, await service.update(id, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(paymentParamsSchema, req);
      sendSuccess(res, await service.remove(id));
    },
  };
}

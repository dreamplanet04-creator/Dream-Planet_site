import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import { createSaleSchema, saleParamsSchema, updateSaleSchema } from "./sales.schemas.js";
import type { SalesService } from "./sales.service.js";

export function createSalesController(service: SalesService) {
  return {
    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(saleParamsSchema, req);
      sendSuccess(res, await service.getById(id));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createSaleSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(saleParamsSchema, req);
      const input = parseBody(updateSaleSchema, req);
      sendSuccess(res, await service.update(id, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(saleParamsSchema, req);
      sendSuccess(res, await service.remove(id));
    },
  };
}

import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import {
  confirmedClientParamsSchema,
  createConfirmedClientSchema,
  updateConfirmedClientSchema,
} from "./confirmed-clients.schemas.js";
import type { ConfirmedClientsService } from "./confirmed-clients.service.js";

export function createConfirmedClientsController(service: ConfirmedClientsService) {
  return {
    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(confirmedClientParamsSchema, req);
      sendSuccess(res, await service.getById(id));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createConfirmedClientSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(confirmedClientParamsSchema, req);
      const input = parseBody(updateConfirmedClientSchema, req);
      sendSuccess(res, await service.update(id, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(confirmedClientParamsSchema, req);
      sendSuccess(res, await service.remove(id));
    },
  };
}

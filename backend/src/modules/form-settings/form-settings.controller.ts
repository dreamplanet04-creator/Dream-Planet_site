import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import {
  createFormSettingSchema,
  formIdParamsSchema,
  updateFormSettingSchema,
} from "./form-settings.schemas.js";
import type { FormSettingsService } from "./form-settings.service.js";

export function createFormSettingsController(service: FormSettingsService) {
  return {
    async listPublic(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listPublished());
    },

    async getPublic(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(formIdParamsSchema, req);
      sendSuccess(res, await service.getPublished(id));
    },

    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(formIdParamsSchema, req);
      sendSuccess(res, await service.getById(id));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createFormSettingSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(formIdParamsSchema, req);
      const input = parseBody(updateFormSettingSchema, req);
      sendSuccess(res, await service.update(id, input));
    },
  };
}

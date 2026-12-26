import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody } from "../../http/validate.js";
import { updateSettingsSchema } from "./settings.schemas.js";
import type { SettingsService } from "./settings.service.js";

export function createSettingsController(service: SettingsService) {
  return {
    async getPublic(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.getPublicSettings());
    },

    async getOne(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.getSettings());
    },

    async update(req: Request, res: Response): Promise<void> {
      const input = parseBody(updateSettingsSchema, req);
      sendSuccess(res, await service.update(input));
    },

    async restoreDefaults(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.restoreDefaults());
    },
  };
}

import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import { slugParamsSchema } from "../shared.schemas.js";
import {
  createDepartureCitySchema,
  updateDepartureCitySchema,
} from "./departure-cities.schemas.js";
import type { DepartureCitiesService } from "./departure-cities.service.js";

export function createDepartureCitiesController(service: DepartureCitiesService) {
  return {
    async listPublic(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listPublished());
    },

    async getPublic(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      sendSuccess(res, await service.getPublished(slug));
    },

    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      sendSuccess(res, await service.getBySlug(slug));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createDepartureCitySchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      const input = parseBody(updateDepartureCitySchema, req);
      sendSuccess(res, await service.update(slug, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      sendSuccess(res, await service.remove(slug));
    },
  };
}

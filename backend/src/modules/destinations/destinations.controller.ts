import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams, parseQuery } from "../../http/validate.js";
import { slugParamsSchema } from "../shared.schemas.js";
import {
  createDestinationSchema,
  destinationListQuerySchema,
  updateDestinationSchema,
} from "./destinations.schemas.js";
import type { DestinationsService } from "./destinations.service.js";

export function createDestinationsController(service: DestinationsService) {
  return {
    async listPublic(req: Request, res: Response): Promise<void> {
      const query = parseQuery(destinationListQuerySchema, req);
      sendSuccess(res, await service.listPublished(query));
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
      const input = parseBody(createDestinationSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      const input = parseBody(updateDestinationSchema, req);
      sendSuccess(res, await service.update(slug, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { slug } = parseParams(slugParamsSchema, req);
      sendSuccess(res, await service.remove(slug));
    },
  };
}

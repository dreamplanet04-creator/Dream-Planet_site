import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams, parseQuery } from "../../http/validate.js";
import { mediaKeyParamsSchema } from "../shared.schemas.js";
import {
  createMediaSchema,
  updateMediaSchema,
  uploadMediaQuerySchema,
} from "./media.schemas.js";
import type { MediaService } from "./media.service.js";

export function createMediaController(service: MediaService) {
  return {
    async listPublic(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listPublished());
    },

    async getPublic(req: Request, res: Response): Promise<void> {
      const { key } = parseParams(mediaKeyParamsSchema, req);
      sendSuccess(res, await service.getPublished(key));
    },

    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { key } = parseParams(mediaKeyParamsSchema, req);
      sendSuccess(res, await service.getByKey(key));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createMediaSchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async upload(req: Request, res: Response): Promise<void> {
      const query = parseQuery(uploadMediaQuerySchema, req);
      const contentType =
        typeof req.headers["content-type"] === "string" ? req.headers["content-type"] : "";
      const body = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
      sendSuccess(
        res,
        await service.upload({
          kind: query.kind,
          folder: query.folder,
          filename: query.filename,
          key: query.key,
          contentType,
          body,
        }),
        201,
      );
    },

    async update(req: Request, res: Response): Promise<void> {
      const { key } = parseParams(mediaKeyParamsSchema, req);
      const input = parseBody(updateMediaSchema, req);
      sendSuccess(res, await service.update(key, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { key } = parseParams(mediaKeyParamsSchema, req);
      sendSuccess(res, await service.remove(key));
    },
  };
}

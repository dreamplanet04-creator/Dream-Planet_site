import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseParams } from "../../http/validate.js";
import { getAuthContext } from "../../middleware/authenticate.js";
import {
  createEnquirySchema,
  enquiryParamsSchema,
  submitEnquirySchema,
  updateEnquirySchema,
} from "./enquiries.schemas.js";
import type { EnquiriesService } from "./enquiries.service.js";

export function createEnquiriesController(service: EnquiriesService) {
  return {
    /** Authenticated website submission; responds with the receipt only. */
    async submitPublic(req: Request, res: Response): Promise<void> {
      const input = parseBody(submitEnquirySchema, req);
      const identity = getAuthContext(req);
      sendSuccess(res, await service.submit(input, identity), 201);
    },

    async listAll(_req: Request, res: Response): Promise<void> {
      sendSuccess(res, await service.listAll());
    },

    async getOne(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(enquiryParamsSchema, req);
      sendSuccess(res, await service.getById(id));
    },

    async create(req: Request, res: Response): Promise<void> {
      const input = parseBody(createEnquirySchema, req);
      sendSuccess(res, await service.create(input), 201);
    },

    async update(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(enquiryParamsSchema, req);
      const input = parseBody(updateEnquirySchema, req);
      sendSuccess(res, await service.update(id, input));
    },

    async remove(req: Request, res: Response): Promise<void> {
      const { id } = parseParams(enquiryParamsSchema, req);
      sendSuccess(res, await service.remove(id));
    },
  };
}

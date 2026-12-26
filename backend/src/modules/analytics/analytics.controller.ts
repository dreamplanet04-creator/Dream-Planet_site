import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseBody, parseQuery } from "../../http/validate.js";
import {
  analyticsQuerySchema,
  resolveAnalyticsRange,
  submitVisitorEventSchema,
} from "./analytics.schemas.js";
import type { AnalyticsService } from "./analytics.service.js";

const DEFAULT_USERS_LIMIT = 50;
const DEFAULT_POPULAR_LIMIT = 5;

export function createAnalyticsController(service: AnalyticsService) {
  /** Parses the shared date-range query once per request. */
  function readQuery(req: Request) {
    const query = parseQuery(analyticsQuerySchema, req);
    return { range: resolveAnalyticsRange(query), limit: query.limit };
  }

  return {
    /**
     * Public website event ingestion; responds with the receipt only. The visitor
     * is identified by the optional-auth middleware from the bearer token, never
     * by the body.
     */
    async recordEvent(req: Request, res: Response): Promise<void> {
      const input = parseBody(submitVisitorEventSchema, req);
      sendSuccess(res, await service.recordEvent(input, req.auth ?? null), 201);
    },

    async summary(req: Request, res: Response): Promise<void> {
      const { range } = readQuery(req);
      sendSuccess(res, await service.getSummary(range));
    },

    async daily(req: Request, res: Response): Promise<void> {
      const { range } = readQuery(req);
      sendSuccess(res, await service.getDailyActivity(range));
    },

    async users(req: Request, res: Response): Promise<void> {
      const { range, limit } = readQuery(req);
      sendSuccess(res, await service.getLoggedInUsers(range, limit ?? DEFAULT_USERS_LIMIT));
    },

    async popular(req: Request, res: Response): Promise<void> {
      const { range, limit } = readQuery(req);
      sendSuccess(res, await service.getPopularContent(range, limit ?? DEFAULT_POPULAR_LIMIT));
    },
  };
}

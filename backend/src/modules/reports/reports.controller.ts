import type { Request, Response } from "express";
import { sendSuccess } from "../../http/responses.js";
import { parseQuery } from "../../http/validate.js";
import { reportQuerySchema } from "./reports.schemas.js";
import type { ReportsService } from "./reports.service.js";

export function createReportsController(service: ReportsService) {
  return {
    async getReport(req: Request, res: Response): Promise<void> {
      const { from, to } = parseQuery(reportQuerySchema, req);
      sendSuccess(res, await service.getSalesReport({ from, to }));
    },
  };
}

import express, { Router } from "express";
import { MAX_UPLOAD_BYTES, UPLOAD_CONTENT_TYPES } from "./media-upload.js";
import { createMediaController } from "./media.controller.js";
import type { MediaService } from "./media.service.js";

/** Public, read-only endpoints. Only published media is returned. */
export function createMediaPublicRouter(service: MediaService): Router {
  const controller = createMediaController(service);
  const router = Router();

  router.get("/", controller.listPublic);
  router.get("/:key", controller.getPublic);

  return router;
}

/** CRM endpoints. Mounted behind authentication and admin authorization. */
export function createMediaCrmRouter(service: MediaService): Router {
  const controller = createMediaController(service);
  const router = Router();

  router.get("/", controller.listAll);
  router.post("/", controller.create);
  // Raw binary upload: the file bytes are the request body and its metadata is
  // passed as query parameters, all validated before anything reaches R2.
  router.post(
    "/uploads",
    express.raw({ type: UPLOAD_CONTENT_TYPES, limit: MAX_UPLOAD_BYTES }),
    controller.upload,
  );
  router.get("/:key", controller.getOne);
  router.patch("/:key", controller.update);
  router.delete("/:key", controller.remove);

  return router;
}

import { Router } from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { openapiDocument } from "./openapi.js";

/** Public path of the generated OpenAPI 3.0.3 document. */
export const OPENAPI_PATH = "/api/openapi.json";
/** Public path of the interactive reference; the UI itself lives under `${DOCS_PATH}/`. */
export const DOCS_PATH = "/api/docs";

/**
 * Swagger UI needs `'unsafe-eval'` because its bundle builds functions with the
 * `Function` constructor. Every other directive keeps helmet's default, and the
 * relaxation is applied to the docs routes only, so the rest of the API stays on
 * `script-src 'self'`.
 */
const docsSecurityHeaders = helmet.contentSecurityPolicy({
  useDefaults: true,
  directives: {
    scriptSrc: ["'self'", "'unsafe-eval'"],
  },
});

const SWAGGER_UI_OPTIONS = {
  customSiteTitle: "Dream Planet API Reference",
  swaggerOptions: {
    // The validator badge would load an image from validator.swagger.io.
    validatorUrl: null,
    persistAuthorization: true,
    displayRequestDuration: true,
    filter: true,
    tryItOutEnabled: false,
  },
};

/**
 * Routes serving the API reference. Both endpoints are anonymous: they publish
 * the static contract only and never read application data.
 */
export function createDocsRouter(): Router {
  const router = Router();
  router.use(docsSecurityHeaders);

  router.get(OPENAPI_PATH, (_req, res) => {
    res.json(openapiDocument);
  });

  // The page loads its assets with relative URLs (`./swagger-ui.css`), which
  // only resolve under the trailing-slash form of the path. Express matches
  // both forms here, so only the bare path redirects and the slashed one
  // continues to the UI handlers below.
  router.get(DOCS_PATH, (req, res, next) => {
    if (req.path.endsWith("/")) {
      next();
      return;
    }
    res.redirect(302, `${DOCS_PATH}/${req.originalUrl.slice(DOCS_PATH.length)}`);
  });

  const renderUi = swaggerUi.setup(openapiDocument, SWAGGER_UI_OPTIONS);

  router.use(
    DOCS_PATH,
    ...swaggerUi.serveFiles(openapiDocument, SWAGGER_UI_OPTIONS),
    (req, res, next) => {
      // Only the index page renders the UI; an unknown asset name falls through
      // to the API's JSON 404 handler.
      if (req.path !== "/") {
        next();
        return;
      }
      renderUi(req, res, next);
    },
  );

  return router;
}

import { z } from "zod";

/** OpenAPI 3.0 Schema Object, also used for the nested JSON Schema fragments. */
export type JsonSchema = Record<string, unknown>;

/** Any Zod schema that can be converted into an OpenAPI Schema Object. */
export type ZodSchema = z.ZodType;

/** OpenAPI security requirement map, e.g. `{ bearerAuth: [] }`. */
export type SecurityRequirement = Record<string, string[]>;

export type ParameterObject = {
  name: string;
  in: "path" | "query";
  required: boolean;
  description?: string;
  schema: JsonSchema;
};

export type MediaTypeObject = { schema: JsonSchema };

export type ResponseObject = {
  description: string;
  content?: Record<string, MediaTypeObject>;
};

/** `$ref` pointer into `components` (`#/components/schemas/...`, `#/components/responses/...`). */
export type RefObject = { $ref: string };

export type RequestBodyObject = {
  description?: string;
  required: boolean;
  content: Record<string, MediaTypeObject>;
};

export type OperationObject = {
  operationId: string;
  tags: string[];
  summary: string;
  description?: string;
  /** Present on every `/api/crm/*` operation, absent on public ones. */
  security?: SecurityRequirement[];
  parameters?: ParameterObject[];
  requestBody?: RequestBodyObject;
  responses: Record<string, ResponseObject | RefObject>;
};

export type HttpMethod = "get" | "post" | "patch" | "delete";

export type PathItemObject = Partial<Record<HttpMethod, OperationObject>>;

export type PathsObject = Record<string, PathItemObject>;

export type TagObject = { name: string; description: string };

export type OpenApiDocument = {
  openapi: "3.0.3";
  info: { title: string; version: string; description: string };
  servers: { url: string; description: string }[];
  tags: TagObject[];
  paths: PathsObject;
  components: {
    securitySchemes: Record<string, JsonSchema>;
    schemas: Record<string, JsonSchema>;
    responses: Record<string, ResponseObject>;
  };
};

/**
 * Options shared by every Zod → OpenAPI conversion:
 * - `target: "openapi-3.0"` keeps the output valid for OpenAPI 3.0.3 (`nullable`
 *   instead of JSON Schema type arrays).
 * - `io` selects the caller-facing (`input`) or API-facing (`output`) side of a
 *   schema, so query strings and defaults are documented the way they are applied.
 * - `unrepresentable: "any"` turns refinements without a JSON Schema equivalent
 *   into an unconstrained schema instead of throwing, so the rest of the object is
 *   still documented.
 * - `reused: "inline"` and `cycles: "ref"` keep `$defs` out of the output: every
 *   converted schema is embedded directly where it is referenced.
 */
const CONVERSION_OPTIONS = {
  target: "openapi-3.0",
  unrepresentable: "any",
  cycles: "ref",
  reused: "inline",
} as const;

function convert(schema: ZodSchema, io: "input" | "output"): JsonSchema {
  const json = z.toJSONSchema(schema, { ...CONVERSION_OPTIONS, io }) as JsonSchema;
  // `$schema` marks a JSON Schema dialect; OpenAPI Schema Objects must not carry it.
  delete json.$schema;
  return json;
}

/** Request side of a schema: the shape a caller must send (path, query, JSON body). */
export function requestSchema(schema: ZodSchema): JsonSchema {
  return convert(schema, "input");
}

/** Response side of a schema: the shape the API returns (defaults applied). */
export function responseSchema(schema: ZodSchema): JsonSchema {
  return convert(schema, "output");
}

/**
 * Expands a Zod object schema into OpenAPI parameters, one per property, so the
 * documented path/query contract is always the schema the route validates with.
 */
export function expandParameters(
  schema: ZodSchema,
  location: "path" | "query",
  descriptions: Record<string, string> = {},
): ParameterObject[] {
  const json = requestSchema(schema);
  const properties = (json.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((json.required as string[] | undefined) ?? []);

  return Object.entries(properties).map(([name, propertySchema]) => {
    const parameter: ParameterObject = {
      name,
      in: location,
      // OpenAPI requires every path parameter to be marked required.
      required: location === "path" || required.has(name),
      schema: propertySchema,
    };
    const description = descriptions[name];
    if (description) parameter.description = description;
    return parameter;
  });
}

export function schemaRef(name: string): RefObject {
  return { $ref: `#/components/schemas/${name}` };
}

export function responseRef(name: string): RefObject {
  return { $ref: `#/components/responses/${name}` };
}

function jsonContent(schema: JsonSchema): Record<string, MediaTypeObject> {
  return { "application/json": { schema } };
}

/** `{ success: true, data }` envelope used by every endpoint except the health checks. */
function successEnvelope(dataSchema: JsonSchema): JsonSchema {
  return {
    type: "object",
    required: ["success", "data"],
    properties: {
      success: { type: "boolean", enum: [true] },
      data: dataSchema,
    },
  };
}

/** 2xx response returning `{ success: true, data: <schema> }` with the payload inlined. */
export function dataResponse(description: string, dataSchema: JsonSchema): ResponseObject {
  return { description, content: jsonContent(successEnvelope(dataSchema)) };
}

/** 2xx response returning `{ success: true, data: <component> }`. */
export function itemResponse(description: string, schemaName: string): ResponseObject {
  return dataResponse(description, schemaRef(schemaName));
}

/** 2xx response returning `{ success: true, data: [<component>] }`. */
export function listResponse(description: string, schemaName: string): ResponseObject {
  return dataResponse(description, { type: "array", items: schemaRef(schemaName) });
}

/** 2xx response whose JSON body is the component schema itself (health, error bodies). */
export function schemaResponse(description: string, schemaName: string): ResponseObject {
  return { description, content: jsonContent(schemaRef(schemaName)) };
}

/** JSON request body referencing a component schema. */
export function jsonBody(schemaName: string, description?: string): RequestBodyObject {
  const body: RequestBodyObject = {
    required: true,
    content: jsonContent(schemaRef(schemaName)),
  };
  if (description) body.description = description;
  return body;
}

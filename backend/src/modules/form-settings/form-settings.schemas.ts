import { z } from "zod";
import { slugSchema } from "../shared.schemas.js";

/** Field input kinds used by the CRM form builder and the public Website forms. */
export const FORM_FIELD_KINDS = ["input", "select", "textarea"] as const;

export const formFieldKindSchema = z.enum(FORM_FIELD_KINDS);

/** Field keys are short identifiers (camelCase) unique within a single form. */
const FORM_FIELD_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** Form documents use their slug as the document ID (`general`, `corporate`, ...). */
export const formIdSchema = slugSchema;

export const formIdParamsSchema = z.object({ id: formIdSchema }).strict();

const optionSchema = z
  .string()
  .trim()
  .min(1, "Option text is required.")
  .max(80, "Option text must be 80 characters or fewer.");

export const formFieldSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, "Field key is required.")
      .max(40, "Field key must be 40 characters or fewer.")
      .regex(
        FORM_FIELD_KEY_PATTERN,
        "Field key must start with a letter and use letters, numbers or underscores only.",
      ),
    label: z
      .string()
      .trim()
      .min(1, "Field label is required.")
      .max(120, "Field label must be 120 characters or fewer."),
    kind: formFieldKindSchema,
    placeholder: z
      .string()
      .trim()
      .max(160, "Placeholder must be 160 characters or fewer.")
      .default(""),
    help: z.string().trim().max(300, "Help text must be 300 characters or fewer.").default(""),
    required: z.boolean().default(false),
    options: z.array(optionSchema).max(50, "A field can have at most 50 options.").default([]),
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.kind === "select") {
      if (field.options.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Select fields need at least one option.",
        });
      }
      const unique = new Set(field.options);
      if (unique.size !== field.options.length) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Select options must be unique.",
        });
      }
    } else if (field.options.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Only select fields can have options.",
      });
    }
  });

/** A form keeps at least one field and every field key is unique within it. */
const formFieldsSchema = z
  .array(formFieldSchema)
  .min(1, "A form needs at least one field.")
  .max(40, "A form can have at most 40 fields.")
  .superRefine((fields, ctx) => {
    const seen = new Set<string>();
    fields.forEach((field, index) => {
      if (seen.has(field.key)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "key"],
          message: `Field key "${field.key}" is used more than once.`,
        });
      }
      seen.add(field.key);
    });
  });

const formSettingFields = {
  name: z
    .string()
    .trim()
    .min(1, "Form name is required.")
    .max(120, "Form name must be 120 characters or fewer."),
  usedOn: z.string().trim().max(200, "Used-on text must be 200 characters or fewer.").default(""),
  heading: z.string().trim().max(200, "Heading must be 200 characters or fewer.").default(""),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be 1000 characters or fewer.")
    .default(""),
  fields: formFieldsSchema,
  submitLabel: z
    .string()
    .trim()
    .min(1, "Submit label is required.")
    .max(60, "Submit label must be 60 characters or fewer."),
  successMessage: z
    .string()
    .trim()
    .max(400, "Success message must be 400 characters or fewer.")
    .default(""),
  popupEnabled: z.boolean().default(false),
  popupHeading: z
    .string()
    .trim()
    .max(200, "Popup heading must be 200 characters or fewer.")
    .default(""),
  popupDescription: z
    .string()
    .trim()
    .max(1000, "Popup description must be 1000 characters or fewer.")
    .default(""),
};

/**
 * Stored Firestore document shape for the `formSettings` collection. `active`
 * marks a form as published on the public Website; documents written before the
 * flag existed are treated as active.
 */
export const formSettingDocumentSchema = z
  .object({
    id: formIdSchema,
    ...formSettingFields,
    active: z.boolean().default(true),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .strict();

export const createFormSettingSchema = z
  .object({
    id: formIdSchema,
    ...formSettingFields,
    active: z.boolean().optional(),
  })
  .strict();

/**
 * PATCH body. Every property is optional and has no default, so a patch only
 * touches the properties the caller actually sent.
 */
export const updateFormSettingSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Form name is required.")
      .max(120, "Form name must be 120 characters or fewer.")
      .optional(),
    usedOn: z.string().trim().max(200, "Used-on text must be 200 characters or fewer.").optional(),
    heading: z.string().trim().max(200, "Heading must be 200 characters or fewer.").optional(),
    description: z
      .string()
      .trim()
      .max(1000, "Description must be 1000 characters or fewer.")
      .optional(),
    fields: formFieldsSchema.optional(),
    submitLabel: z
      .string()
      .trim()
      .min(1, "Submit label is required.")
      .max(60, "Submit label must be 60 characters or fewer.")
      .optional(),
    successMessage: z
      .string()
      .trim()
      .max(400, "Success message must be 400 characters or fewer.")
      .optional(),
    popupEnabled: z.boolean().optional(),
    popupHeading: z
      .string()
      .trim()
      .max(200, "Popup heading must be 200 characters or fewer.")
      .optional(),
    popupDescription: z
      .string()
      .trim()
      .max(1000, "Popup description must be 1000 characters or fewer.")
      .optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update.",
  });

export type FormField = z.infer<typeof formFieldSchema>;
export type FormSettingDocument = z.infer<typeof formSettingDocumentSchema>;
export type CreateFormSettingInput = z.infer<typeof createFormSettingSchema>;
export type UpdateFormSettingInput = z.infer<typeof updateFormSettingSchema>;

/** Public website payload: active forms only, without admin-only metadata. */
export type PublicFormSetting = Omit<FormSettingDocument, "active" | "createdAt" | "updatedAt">;

import { randomBytes, randomUUID } from "node:crypto";

import { ApiError } from "../../http/api-error.js";
import type { ValidationIssue } from "../../http/validate.js";

export type MediaUploadKind = "image" | "pdf";

/** Logical R2 folders allowed for each upload kind. */
export const MEDIA_UPLOAD_FOLDERS: Record<MediaUploadKind, readonly string[]> = {
  image: ["destinations", "packages", "gallery", "reviews", "banners"],
  pdf: ["itineraries"],
};

export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = MAX_PDF_UPLOAD_BYTES;

/** MIME types accepted per upload kind, mapped to their allowed file extensions. */
const KIND_MIME_EXTENSIONS: Record<MediaUploadKind, Record<string, readonly string[]>> = {
  image: {
    "image/jpeg": ["jpg", "jpeg"],
    "image/png": ["png"],
    "image/webp": ["webp"],
  },
  pdf: {
    "application/pdf": ["pdf"],
  },
};

/** `express.raw` content types: only these are buffered by the upload route. */
export const UPLOAD_CONTENT_TYPES = [
  ...Object.keys(KIND_MIME_EXTENSIONS.image),
  ...Object.keys(KIND_MIME_EXTENSIONS.pdf),
];

/** Image-only subset used by the public review photo route. */
export const IMAGE_UPLOAD_CONTENT_TYPES = Object.keys(KIND_MIME_EXTENSIONS.image);

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWithBytes(bytes: Uint8Array, expected: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((value, index) => bytes[offset + index] === value);
}

/** Checks the real file bytes against the declared MIME type (frontend headers are not trusted). */
function matchesFileSignature(mimeType: string, bytes: Uint8Array): boolean {
  switch (mimeType) {
    case "image/jpeg":
      return startsWithBytes(bytes, JPEG_SIGNATURE);
    case "image/png":
      return startsWithBytes(bytes, PNG_SIGNATURE);
    case "image/webp":
      return (
        startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case "application/pdf":
      return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    default:
      return false;
  }
}

function validationFailure(issue: ValidationIssue): ApiError {
  return ApiError.validation("File upload validation failed.", [issue]);
}

export interface UploadFileInput {
  kind: MediaUploadKind;
  folder: string;
  filename: string;
  /** Request `Content-Type` header (may include parameters such as charset). */
  contentType: string;
  body: Uint8Array | null;
  /** Optional client-provided media key; generated when omitted. */
  key?: string | undefined;
}

export interface ValidatedUploadFile {
  mimeType: string;
  extension: string;
  filename: string;
  size: number;
  body: Uint8Array;
}

function cleanFilename(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const withoutControls = base.replace(
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u001f\u007f]/g,
    "",
  );
  return withoutControls.trim();
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 && dot < filename.length - 1 ? filename.slice(dot + 1).toLowerCase() : "";
}

export function validateUploadFile(input: UploadFileInput): ValidatedUploadFile {
  const folders = MEDIA_UPLOAD_FOLDERS[input.kind];
  if (!folders.includes(input.folder)) {
    throw validationFailure({
      path: "folder",
      message: `Folder must be one of: ${folders.join(", ")}.`,
    });
  }

  const mimeType = input.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const allowedExtensions = KIND_MIME_EXTENSIONS[input.kind][mimeType];
  if (!allowedExtensions) {
    const supported = Object.keys(KIND_MIME_EXTENSIONS[input.kind]).join(", ");
    throw validationFailure({
      path: "file",
      message:
        input.kind === "image"
          ? `Images must use one of these content types: ${supported}.`
          : `PDFs must use content type ${supported}.`,
    });
  }

  const filename = cleanFilename(input.filename);
  if (!filename) {
    throw validationFailure({ path: "filename", message: "A file name is required." });
  }
  const extension = extensionOf(filename);
  if (!extension) {
    throw validationFailure({
      path: "filename",
      message: "The file name must include an extension.",
    });
  }
  if (!allowedExtensions.includes(extension)) {
    throw validationFailure({
      path: "filename",
      message: `A ${mimeType} file must use the extension ${allowedExtensions
        .map((value) => `.${value}`)
        .join(" or ")}.`,
    });
  }

  const body = input.body;
  if (!body || body.byteLength === 0) {
    throw validationFailure({ path: "file", message: "The uploaded file is empty." });
  }

  const limit = input.kind === "image" ? MAX_IMAGE_UPLOAD_BYTES : MAX_PDF_UPLOAD_BYTES;
  if (body.byteLength > limit) {
    const limitMb = limit / (1024 * 1024);
    throw validationFailure({
      path: "file",
      message: `${input.kind === "image" ? "Images" : "PDFs"} must be ${limitMb} MB or smaller.`,
    });
  }

  if (!matchesFileSignature(mimeType, body)) {
    throw validationFailure({
      path: "file",
      message: `The file contents do not match the declared ${mimeType} type.`,
    });
  }

  return { mimeType, extension, filename, size: body.byteLength, body };
}

export function slugFromFilename(filename: string): string {
  const withoutExtension = filename.replace(/\.[^.]+$/, "");
  const slug = withoutExtension
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "file";
}

/** Unique Firestore media key (`MEDIA_KEY_PATTERN`); the random suffix prevents collisions. */
export function generateMediaKey(input: { folder: string; filename: string }): string {
  const token = randomBytes(4).toString("hex");
  return `${input.folder}-${slugFromFilename(input.filename)}-${token}`;
}

/** Unique R2 object key inside the logical folder; never reuses an existing key. */
export function generateObjectKey(input: {
  kind: MediaUploadKind;
  folder: string;
  filename: string;
  extension: string;
}): string {
  const prefix = input.kind === "image" ? "media/images" : "media/pdfs";
  return `${prefix}/${input.folder}/${randomUUID()}-${slugFromFilename(input.filename)}.${input.extension}`;
}

import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";

/** Minimal object-storage surface used by the media upload flow (Cloudflare R2). */
export interface MediaObjectStorage {
  /** Uploads bytes under `objectKey`. Callers must never overwrite an existing object. */
  put(input: { objectKey: string; body: Uint8Array; contentType: string }): Promise<void>;
  /** Returns whether an object already exists at `objectKey`. */
  exists(objectKey: string): Promise<boolean>;
  /** Deletes an object; deleting an object that is already gone is not an error. */
  remove(objectKey: string): Promise<void>;
}

function isNotFoundError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as {
    name?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  if (candidate.name === "NotFound" || candidate.name === "NoSuchKey") return true;
  return candidate.$metadata?.httpStatusCode === 404;
}

/** Cloudflare R2 adapter over the existing S3-compatible client and bucket. */
export function createR2MediaStorage(client: S3Client, bucket: string): MediaObjectStorage {
  return {
    async put({ objectKey, body, contentType }) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: body,
          ContentType: contentType,
        }),
      );
    },
    async exists(objectKey) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
        return true;
      } catch (error) {
        if (isNotFoundError(error)) return false;
        throw error;
      }
    },
    async remove(objectKey) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    },
  };
}

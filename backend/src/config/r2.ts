import "dotenv/config";

import { S3Client } from "@aws-sdk/client-s3";

const requiredEnvironmentVariables = {
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID?.trim(),
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID?.trim(),
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY?.trim(),
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME?.trim(),
  R2_ENDPOINT: process.env.R2_ENDPOINT?.trim(),
  R2_REGION: process.env.R2_REGION?.trim(),
} as const;

const missingVariables = Object.entries(requiredEnvironmentVariables)
  .filter(([, value]) => !value?.trim())
  .map(([name]) => name);

const isR2Configured = [
  requiredEnvironmentVariables.R2_ACCOUNT_ID,
  requiredEnvironmentVariables.R2_ACCESS_KEY_ID,
  requiredEnvironmentVariables.R2_SECRET_ACCESS_KEY,
  requiredEnvironmentVariables.R2_BUCKET_NAME,
  requiredEnvironmentVariables.R2_ENDPOINT,
].some((value) => Boolean(value));

if (isR2Configured && missingVariables.length > 0) {
  throw new Error(
    `Missing required Cloudflare R2 environment variable(s): ${missingVariables.join(", ")}`,
  );
}

const {
  R2_ACCOUNT_ID: accountId,
  R2_ACCESS_KEY_ID: accessKeyId,
  R2_SECRET_ACCESS_KEY: secretAccessKey,
  R2_BUCKET_NAME: r2Bucket,
  R2_ENDPOINT: r2Endpoint,
  R2_REGION: r2Region,
} = requiredEnvironmentVariables;

export const r2Client = !isR2Configured
  ? null
  : new S3Client({
      endpoint: r2Endpoint!,
      region: r2Region!,
      credentials: {
        accessKeyId: accessKeyId!,
        secretAccessKey: secretAccessKey!,
      },
      forcePathStyle: true,
    });

export const r2BucketName = !isR2Configured ? null : r2Bucket!;
export const R2_BUCKET_NAME = r2BucketName;
export const bucketName = r2BucketName;

export function requireR2Configuration(): {
  client: S3Client;
  bucket: string;
} {
  if (!r2Client || !r2BucketName) {
    throw new Error(
      "Cloudflare R2 is not configured. Set all required R2 environment variables.",
    );
  }

  return { client: r2Client, bucket: r2BucketName };
}

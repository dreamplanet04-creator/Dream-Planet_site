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

if (missingVariables.length > 0) {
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

const endpoint = r2Endpoint!;
const region = r2Region!;

export const r2Client = new S3Client({
  endpoint,
  region,
  credentials: {
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
  },
  forcePathStyle: true,
});

export const r2BucketName = r2Bucket!;
export const R2_BUCKET_NAME = r2Bucket!;
export const bucketName = r2BucketName;

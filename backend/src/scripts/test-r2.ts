import { HeadBucketCommand } from "@aws-sdk/client-s3";

import { requireR2Configuration } from "../config/r2.js";

async function testR2Connectivity(): Promise<void> {
  const { bucket, client } = requireR2Configuration();

  try {
    await client.send(
      new HeadBucketCommand({
        Bucket: bucket,
      }),
    );

    console.log(`R2 connectivity test succeeded for bucket "${bucket}".`);
  } catch {
    console.error("R2 connectivity test failed. The bucket could not be reached or accessed.");
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
}

await testR2Connectivity();

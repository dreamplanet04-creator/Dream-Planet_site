import { HeadBucketCommand } from "@aws-sdk/client-s3";

import { r2BucketName, r2Client } from "../config/r2.js";

async function testR2Connectivity(): Promise<void> {
  try {
    await r2Client.send(
      new HeadBucketCommand({
        Bucket: r2BucketName,
      }),
    );

    console.log(`R2 connectivity test succeeded for bucket "${r2BucketName}".`);
  } catch {
    console.error("R2 connectivity test failed. The bucket could not be reached or accessed.");
    process.exitCode = 1;
  } finally {
    r2Client.destroy();
  }
}

await testR2Connectivity();

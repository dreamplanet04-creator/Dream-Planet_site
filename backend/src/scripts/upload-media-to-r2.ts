import "dotenv/config";

import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PutObjectCommand } from "@aws-sdk/client-s3";

import { db } from "../config/firebase.js";
import { r2BucketName, r2Client } from "../config/r2.js";

type MediaDocument = {
  key: string;
  sourcePath: string;
  objectKey: string;
};

const args = process.argv.slice(2);
const apply = args.length === 1 && args[0] === "--apply";

if (args.length > 0 && !apply) {
  console.error("Unknown argument(s). Usage: npm run media:upload [-- --apply]");
  r2Client.destroy();
  process.exitCode = 2;
} else {
  try {
    const snapshot = await db.collection("media").get();
    const mediaDocuments: MediaDocument[] = snapshot.docs.map((document) => {
      const data = document.data();
      return {
        key:
          typeof data.key === "string" && data.key.trim()
            ? data.key.trim()
            : document.id,
        sourcePath:
          typeof data.sourcePath === "string" ? data.sourcePath.trim() : "",
        objectKey:
          typeof data.objectKey === "string" ? data.objectKey.trim() : "",
      };
    });

    const scriptDirectory = dirname(fileURLToPath(import.meta.url));
    const backendDirectory = resolve(scriptDirectory, "../..");
    const parentDirectory = resolve(backendDirectory, "..");
    const frontendProjectDirectory =
      resolve(parentDirectory, "creative-reference-studio-manthan");

    const objectKeyCounts = new Map<string, number>();
    for (const media of mediaDocuments) {
      if (media.objectKey) {
        objectKeyCounts.set(
          media.objectKey,
          (objectKeyCounts.get(media.objectKey) ?? 0) + 1,
        );
      }
    }

    const duplicateObjectKeys = [...objectKeyCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([objectKey]) => objectKey);

    const missingFields: MediaDocument[] = mediaDocuments.filter(
      (media) => !media.sourcePath || !media.objectKey,
    );
    const missingFiles: { key: string; sourcePath: string }[] = [];
    const plannedUploads: { media: MediaDocument; sourceFile: string }[] = [];

    for (const media of mediaDocuments) {
      if (!media.sourcePath || !media.objectKey) continue;

      const candidateDirectories = [
        frontendProjectDirectory,
        parentDirectory,
      ];
      let sourceFile = "";

      for (const candidateDirectory of candidateDirectories) {
        const candidate = resolve(candidateDirectory, media.sourcePath);
        try {
          await stat(candidate);
          sourceFile = candidate;
          break;
        } catch {
          // Try the next supported frontend root.
        }
      }

      if (!sourceFile) {
        missingFiles.push({
          key: media.key,
          sourcePath: media.sourcePath,
        });
      } else {
        plannedUploads.push({ media, sourceFile });
      }
    }

    if (duplicateObjectKeys.length > 0) {
      console.error(
        `Duplicate R2 object key(s): ${duplicateObjectKeys.join(", ")}`,
      );
    }
    if (missingFields.length > 0) {
      console.error(
        `Media records missing sourcePath or objectKey: ${missingFields
          .map((media) => media.key)
          .join(", ")}`,
      );
    }
    if (missingFiles.length > 0) {
      for (const missingFile of missingFiles) {
        console.error(
          `Missing source file for "${missingFile.key}": ${missingFile.sourcePath}`,
        );
      }
    }

    const preflightPassed =
      missingFields.length === 0 &&
      missingFiles.length === 0 &&
      duplicateObjectKeys.length === 0;

    let successfulUploads = 0;
    let failures = 0;

    if (apply && preflightPassed) {
      for (const { media, sourceFile } of plannedUploads) {
        const extension = extname(sourceFile).toLowerCase();
        const contentType =
          extension === ".jpg" || extension === ".jpeg"
            ? "image/jpeg"
            : extension === ".webp"
              ? "image/webp"
              : null;

        if (!contentType) {
          console.error(
            `Unsupported media file type for "${media.key}": ${extname(sourceFile)}`,
          );
          failures += 1;
          continue;
        }

        try {
          const body = await readFile(sourceFile);
          await r2Client.send(
            new PutObjectCommand({
              Bucket: r2BucketName,
              Key: media.objectKey,
              Body: body,
              ContentType: contentType,
            }),
          );
          successfulUploads += 1;
          console.log(`Uploaded "${media.objectKey}".`);
        } catch {
          failures += 1;
          console.error(`Upload failed for "${media.objectKey}".`);
        }
      }
    }

    const plannedUploadCount = preflightPassed
      ? plannedUploads.length
      : 0;

    console.log(
      [
        `Summary: total files=${mediaDocuments.length}`,
        `missing files=${missingFiles.length}`,
        `planned uploads=${plannedUploadCount}`,
        `successful uploads=${successfulUploads}`,
        `failures=${failures}`,
        `mode=${apply ? "apply" : "dry-run"}`,
      ].join(", "),
    );

    if (!preflightPassed || (apply && failures > 0)) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(
      "Media upload script failed:",
      error instanceof Error ? error.message : "Unknown error.",
    );
    process.exitCode = 1;
  } finally {
    r2Client.destroy();
  }
}

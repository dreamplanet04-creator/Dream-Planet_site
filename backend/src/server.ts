import "dotenv/config";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { auth, db } from "./config/firebase.js";
import { r2BucketName, r2Client } from "./config/r2.js";
import { createR2MediaStorage } from "./services/media-storage.js";

const app = createApp({
  db,
  verifyToken: async (idToken) => {
    const decoded = await auth.verifyIdToken(idToken);
    return { uid: decoded.uid, email: decoded.email ?? null };
  },
  r2PublicBaseUrl: env.r2PublicBaseUrl,
  mediaStorage:
    r2Client && r2BucketName
      ? createR2MediaStorage(r2Client, r2BucketName)
      : null,
});

app.listen(env.port, "0.0.0.0", () => {
  console.log(`API server listening on port ${env.port}`);
});
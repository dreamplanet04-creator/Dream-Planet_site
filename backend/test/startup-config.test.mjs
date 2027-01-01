import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const backendRoot = fileURLToPath(new URL("../", import.meta.url));
const noDotenvFile = resolve(backendRoot, ".startup-config-test-no-dotenv");

function runIsolated(source, overrides = {}) {
  const env = {
    ...process.env,
    DOTENV_CONFIG_PATH: noDotenvFile,
    ...overrides,
  };

  return execFileSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "-e", source],
    {
      cwd: backendRoot,
      env,
      encoding: "utf8",
    },
  );
}

test("Cloud Run Firebase initialization accepts its service identity", () => {
  const output = runIsolated(
    "import { auth, db } from './src/config/firebase.ts'; console.log(Boolean(auth && db));",
    {
      NODE_ENV: "",
      K_SERVICE: "startup-config-test",
      FIREBASE_PROJECT_ID: "startup-config-test",
      FIREBASE_SERVICE_ACCOUNT_JSON: "",
      FIREBASE_SERVICE_ACCOUNT_PATH: "",
      GOOGLE_APPLICATION_CREDENTIALS: "",
    },
  );

  assert.equal(output.trim(), "true");
});

test("R2 is optional when absent but rejects a partial configuration", () => {
  const optionalOutput = runIsolated(
    "import { r2Client, r2BucketName } from './src/config/r2.ts'; console.log(String(r2Client === null && r2BucketName === null));",
    {
      R2_ACCOUNT_ID: "",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
      R2_BUCKET_NAME: "",
      R2_ENDPOINT: "",
      R2_REGION: "auto",
    },
  );

  assert.equal(optionalOutput.trim(), "true");

  const partialOutput = runIsolated(
    "try { await import('./src/config/r2.ts'); } catch (error) { if (!error.message.includes('Missing required Cloudflare R2 environment variable(s)')) throw error; console.log('rejected'); }",
    {
      R2_ACCOUNT_ID: "configured",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
      R2_BUCKET_NAME: "",
      R2_ENDPOINT: "",
      R2_REGION: "auto",
    },
  );

  assert.equal(partialOutput.trim(), "rejected");
});

import "dotenv/config";
import { db } from "../config/firebase.js";
import { migrateFrontendData } from "../migrations/migrate-frontend-data.js";

const args = process.argv.slice(2);
const unknownArgs = args.filter((arg) => arg !== "--apply");

if (unknownArgs.length) {
  console.error(`Unknown argument(s): ${unknownArgs.join(", ")}`);
  console.error("Usage: npm run migrate:data [-- --apply]");
  process.exitCode = 2;
} else {
  try {
    const mode = args.includes("--apply") ? "apply" : "dry-run";
    const report = await migrateFrontendData(db, mode);
    console.log(JSON.stringify(report, null, 2));
    if (
      report.status === "blocked" ||
      report.status === "completed-with-issues" ||
      report.status === "completed-with-unknown-outcomes"
    ) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(
      "Frontend data migration failed:",
      error instanceof Error ? error.message : "Unknown error.",
    );
    process.exitCode = 1;
  }
}

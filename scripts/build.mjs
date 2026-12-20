import { execSync } from "node:child_process";

// Keep the existing Workers Builds command and ordinary local Next.js builds.
execSync(process.env.WORKERS_CI === "1" ? "npm run build:worker" : "npm run build:next", {
  stdio: "inherit",
});

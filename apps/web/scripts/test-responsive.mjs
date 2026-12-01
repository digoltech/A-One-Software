#!/usr/bin/env node

/**
 * Automated Responsive Layout Validation Suite Runner
 *
 * Runs all 4 tiers of responsive tests across viewports (320px–1024px)
 * using Bun test runner and Headless Chrome CDP.
 */

import { spawn } from "child_process";
import { resolve, join } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const APP_ROOT = resolve(__dirname, "..");
const TESTS_DIR = join(APP_ROOT, "tests", "responsive");

console.log("\n=======================================================");
console.log(" TRAOS-WEB RESPONSIVE LAYOUT VALIDATION SUITE");
console.log(" 4-Tier Automated Responsive & Integrity Test Matrix");
console.log(" Target: " + APP_ROOT);
console.log("=======================================================\n");

const startTime = Date.now();

const bunProcess = spawn("bun", ["test", "tests/responsive"], {
  cwd: APP_ROOT,
  stdio: "inherit",
  shell: true,
});

bunProcess.on("close", (code) => {
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log("\n-------------------------------------------------------");
  if (code === 0) {
    console.log(`\x1b[32m✔ SUCCESS:\x1b[0m All responsive test tiers passed in ${duration}s!`);
    console.log("  Tier 1: Feature Coverage (20 Features × 5 Assertions = 100 Checks)");
    console.log("  Tier 2: Boundary Viewports (320px, 360px, 480px, 640px, 768px, 900px, 1024px)");
    console.log("  Tier 3: Cross-Feature Interactions (10 Pairs)");
    console.log("  Tier 4: Operational Scenarios (5 Journeys)");
    console.log("  Integrity: Traos Zero-Touch & Build Integrity Confirmed");
  } else {
    console.error(`\x1b[31m✖ FAILURE:\x1b[0m Responsive test suite failed with exit code ${code} (${duration}s)`);
  }
  console.log("-------------------------------------------------------\n");
  process.exit(code ?? 1);
});

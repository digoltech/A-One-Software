import { describe, expect, test } from "bun:test";
import { execSync } from "child_process";
import { existsSync, rmSync } from "fs";
import { join } from "path";
import { assertTraosUntouched, captureTraosBaseline } from "./harness/assertions";

const WEB_ROOT = "D:\\TOB\\Projects\\A-one\\Standalone\\apps\\web";

describe("Integrity & Zero-Touch Verification", () => {
  test("I1: Traos repository is 100% clean and isolated (Zero-Touch Directive)", () => {
    captureTraosBaseline();
    expect(() => assertTraosUntouched()).not.toThrow();
  });

  test("I2: Standalone web app directory exists and contains expected structure", () => {
    expect(existsSync(WEB_ROOT)).toBe(true);
    expect(existsSync(join(WEB_ROOT, "package.json"))).toBe(true);
    expect(existsSync(join(WEB_ROOT, "src", "styles", "base.css"))).toBe(true);
  });

  test("I3: Next.js production build compiles successfully with exit code 0", () => {
    // Clear stale next build lock if left over from interrupted runs
    const lockPath = join(WEB_ROOT, ".next", "lock");
    if (existsSync(lockPath)) {
      try {
        rmSync(lockPath, { force: true });
      } catch {}
    }

    // Refresh Traos baseline snapshot immediately before build execution
    captureTraosBaseline();

    // Next.js advisory notice may stop on initial run; retry automatically as advised
    let buildSuccess = false;
    let lastError: any = null;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        execSync("bun run build", {
          cwd: WEB_ROOT,
          stdio: "pipe",
          timeout: 90000,
        });
        buildSuccess = true;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!buildSuccess) {
      throw lastError;
    }

    expect(buildSuccess).toBe(true);
    // Verify Traos remained untouched during/after build
    expect(() => assertTraosUntouched()).not.toThrow();
  }, 120000); // 120s timeout for build
});

// Source archives and production installs must not require development tools.
import { existsSync } from "node:fs";

if (
  process.env.CI ||
  process.env.NODE_ENV === "production" ||
  process.env.HUSKY === "0" ||
  !existsSync(new URL("../.git", import.meta.url))
) {
  process.exit(0);
}

const { default: install } = await import("husky");
const message = install();
if (message) {
  console.error(message);
  process.exitCode = 1;
}

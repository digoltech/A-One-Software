import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function git(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || "Git failed");
  return result.stdout;
}

const args = process.argv.slice(2);
const write = args[0] === "--write";
let files;
if (args[0] === "--diff") {
  const base = args[1];
  const head = args[2] || "HEAD";
  // Refs arrive from CI environment variables, never from shell interpolation.
  const validRef = /^[a-zA-Z0-9_./-]+$/;
  if (!base || !validRef.test(base) || !validRef.test(head)) {
    throw new Error("Usage: check-files.mjs --diff <base> [head]");
  }
  const output = /^0+$/.test(base)
    ? git(["ls-tree", "-rz", "--name-only", head])
    : git([
        "diff",
        "--name-only",
        "-z",
        "--diff-filter=ACMR",
        `${base}...${head}`,
        "--",
      ]);
  files = output.split("\0").filter(Boolean);
} else {
  files = write ? args.slice(1) : args;
}

files = [...new Set(files.map((file) => path.resolve(root, file)))];
const formatFiles = [];
const lintFiles = { web: [], api: [], root: [] };
for (const file of files) {
  const relative = path.relative(root, file).replaceAll("\\", "/");
  if (relative.startsWith("../") || path.isAbsolute(relative)) {
    throw new Error(`File outside repository: ${file}`);
  }
  if (!existsSync(file)) continue;
  const info = await prettier.getFileInfo(file, {
    ignorePath: path.join(root, ".prettierignore"),
    resolveConfig: true,
  });
  if (info.ignored) continue;
  if (info.inferredParser) formatFiles.push(file);
  if (/\.(?:[cm]?[jt]s|[jt]sx)$/.test(file)) {
    const group = relative.startsWith("apps/web/")
      ? "web"
      : relative.startsWith("apps/api/")
        ? "api"
        : "root";
    lintFiles[group].push(file);
  }
}

// Chunk argument arrays for Windows command-line limits; never construct shell commands.
function chunks(files) {
  const batches = [];
  let batch = [];
  let size = 0;
  for (const file of files) {
    if (size + file.length > 6000 && batch.length) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(file);
    size += file.length + 3;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

for (const batch of chunks(formatFiles)) {
  run(process.execPath, [
    require.resolve("prettier/bin/prettier.cjs"),
    write ? "--write" : "--check",
    "--",
    ...batch,
  ]);
}
for (const [group, paths] of Object.entries(lintFiles)) {
  const workspace = group === "root" ? "apps/api" : `apps/${group}`;
  const workspaceRequire = createRequire(
    path.join(root, workspace, "package.json"),
  );
  const cli = path.join(
    path.dirname(workspaceRequire.resolve("eslint/package.json")),
    "bin/eslint.js",
  );
  const config =
    group === "root" ? "eslint.config.mjs" : `${workspace}/eslint.config.js`;
  for (const batch of chunks(paths)) {
    run(process.execPath, [
      cli,
      "--config",
      config,
      "--max-warnings=0",
      "--",
      ...batch,
    ]);
  }
}
console.info(`Changed-file checks passed (${files.length} files considered).`);

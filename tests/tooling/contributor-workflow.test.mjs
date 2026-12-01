import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fileURLToPath(new URL("../../", import.meta.url));

function execute(cwd, command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      CI: "",
      NODE_ENV: "development",
      HUSKY: "1",
      ...env,
    },
  });
  if (result.error) throw result.error;
  return result;
}

function success(result) {
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  return result.stdout.trim();
}

function fixture(t) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "a one hooks "));
  t.after(() => {
    assert.equal(path.dirname(cwd), path.resolve(os.tmpdir()));
    rmSync(cwd, { recursive: true, force: true });
  });
  for (const file of [
    "package.json",
    ".gitignore",
    ".gitattributes",
    ".prettierrc.json",
    ".prettierignore",
    "commitlint.config.cjs",
    "lint-staged.config.mjs",
    "eslint.config.mjs",
    "scripts/check-files.mjs",
    ".husky/install.mjs",
    ".husky/pre-commit",
    ".husky/commit-msg",
    "apps/api/package.json",
    "apps/api/eslint.config.js",
    "apps/web/package.json",
    "apps/web/eslint.config.js",
  ]) {
    const target = path.join(cwd, file);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(path.join(source, file), target);
  }
  for (const directory of [
    "node_modules",
    "apps/api/node_modules",
    "apps/web/node_modules",
  ]) {
    symlinkSync(
      path.join(source, directory),
      path.join(cwd, directory),
      "junction",
    );
  }
  const git = (...args) => execute(cwd, "git", args);
  success(git("init", "--initial-branch=main"));
  success(git("config", "user.name", "Contributor tooling test"));
  success(git("config", "user.email", "tooling@example.invalid"));
  success(git("config", "commit.gpgsign", "false"));
  success(git("config", "core.autocrlf", "false"));
  success(execute(cwd, process.execPath, [".husky/install.mjs"]));
  success(git("add", "."));
  success(
    execute(cwd, "git", ["commit", "-m", "chore: initialize fixture"], {
      HUSKY: "0",
    }),
  );
  return {
    cwd,
    git,
    write: (file, contents) => {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), contents);
    },
  };
}

test("hooks install, accept a documentation commit, and reject an invalid message", (t) => {
  const { cwd, git, write } = fixture(t);
  assert.equal(success(git("config", "--get", "core.hooksPath")), ".husky/_");
  write("notes with spaces.md", "# Contributor notes\n");
  success(git("add", "."));
  success(git("commit", "-m", "docs: explain contribution workflow"));
  write("notes with spaces.md", "# Updated contributor notes\n");
  success(git("add", "."));
  const rejected = git("commit", "-m", "updated things");
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stdout + rejected.stderr, /subject-empty|type-empty/);
  assert.match(
    readFileSync(path.join(cwd, "notes with spaces.md"), "utf8"),
    /Updated/,
  );
});

test("pre-commit formats staged code and blocks lint violations", (t) => {
  const { git, write } = fixture(t);
  write("packages/shared/src/example.ts", "export const answer=42\n");
  success(git("add", "."));
  success(git("commit", "-m", "feat(shared): add answer"));
  assert.equal(
    success(git("show", "HEAD:packages/shared/src/example.ts")),
    "export const answer = 42;",
  );
  write("packages/shared/src/example.ts", "const unused = 42;\n");
  success(git("add", "."));
  const rejected = git("commit", "-m", "feat(shared): introduce unused value");
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stdout + rejected.stderr, /no-unused-vars/);
});

test("pre-commit preserves unstaged edits in a partially staged file", (t) => {
  const { cwd, git, write } = fixture(t);
  const file = "packages/shared/src/partial.ts";
  const initial = Array.from(
    { length: 12 },
    (_, i) => `export const value${i} = ${i};\n`,
  ).join("");
  write(file, initial);
  success(git("add", "."));
  success(git("commit", "-m", "test(shared): add partial staging fixture"));
  const staged = initial.replace("value0 = 0;", "value0=100");
  write(file, staged);
  success(git("add", file));
  write(file, staged.replace("value11 = 11;", "value11 = 999;"));
  success(git("commit", "-m", "fix(shared): update staged value"));
  const committed = success(git("show", `HEAD:${file}`));
  assert.match(committed, /value0 = 100;/);
  assert.match(committed, /value11 = 11;/);
  assert.match(readFileSync(path.join(cwd, file), "utf8"), /value11 = 999;/);
  assert.match(success(git("diff", "--", file)), /value11 = 999;/);
});

test("read-only diff checks handle spaces, deletions, empty diffs, and lint failures", (t) => {
  const { cwd, git, write } = fixture(t);
  const base = success(git("rev-parse", "HEAD"));
  const check = (from = base) =>
    execute(cwd, process.execPath, [
      "scripts/check-files.mjs",
      "--diff",
      from,
      "HEAD",
    ]);
  success(check());
  write("notes with spaces.md", "# Notes\n");
  write("opaque.asset", "not a supported formatter input\n");
  success(git("add", "."));
  success(
    execute(cwd, "git", ["commit", "-m", "docs: add notes"], { HUSKY: "0" }),
  );
  success(check());
  success(git("rm", "notes with spaces.md", "opaque.asset"));
  success(
    execute(cwd, "git", ["commit", "-m", "docs: remove notes"], { HUSKY: "0" }),
  );
  success(check());
  const badFile = "packages/shared/src/bad.ts";
  write(badFile, "export const bad=1\n");
  success(git("add", "."));
  success(
    execute(cwd, "git", ["commit", "-m", "test: add bad formatting fixture"], {
      HUSKY: "0",
    }),
  );
  const before = readFileSync(path.join(cwd, badFile), "utf8");
  assert.notEqual(check().status, 0);
  assert.equal(readFileSync(path.join(cwd, badFile), "utf8"), before);
  write(badFile, "const unused = 1;\n");
  success(git("add", "."));
  success(
    execute(cwd, "git", ["commit", "-m", "test: add lint failure fixture"], {
      HUSKY: "0",
    }),
  );
  const rejected = check();
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stdout + rejected.stderr, /no-unused-vars/);
});

test("installation skips CI, production, explicit disablement, and source archives", (t) => {
  const { cwd, git } = fixture(t);
  success(git("config", "--unset", "core.hooksPath"));
  for (const env of [
    { CI: "true" },
    { NODE_ENV: "production" },
    { HUSKY: "0" },
  ]) {
    success(execute(cwd, process.execPath, [".husky/install.mjs"], env));
    assert.equal(git("config", "--get", "core.hooksPath").status, 1);
  }
  const archive = path.join(cwd, "archive");
  mkdirSync(path.join(archive, ".husky"), { recursive: true });
  copyFileSync(
    path.join(cwd, ".husky/install.mjs"),
    path.join(archive, ".husky/install.mjs"),
  );
  success(execute(archive, process.execPath, [".husky/install.mjs"]));
});

test("changed-file checks select API and React workspace rules", (t) => {
  const { cwd, write } = fixture(t);
  const web = "apps/web/src/Widget.tsx";
  const api = "apps/api/src/example.ts";
  const check = (...files) =>
    execute(cwd, process.execPath, [
      "scripts/check-files.mjs",
      "--write",
      ...files,
    ]);
  write(web, "export function Widget() { return null; }\n");
  write(api, "export const answer = 42;\n");
  success(check(web, api));
  write(api, "const unused = 42;\n");
  const rejectedApi = check(api);
  assert.notEqual(rejectedApi.status, 0);
  assert.match(rejectedApi.stdout + rejectedApi.stderr, /no-unused-vars/);
  write(
    web,
    'import { useState } from "react";\nexport function Widget({ enabled }: { enabled: boolean }) { if (enabled) { useState(0); } return null; }\n',
  );
  const rejectedWeb = check(web);
  assert.notEqual(rejectedWeb.status, 0);
  assert.match(
    rejectedWeb.stdout + rejectedWeb.stderr,
    /react-hooks\/rules-of-hooks/,
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git, prepareGit, publish } from "../src/git.mjs";

test("fetch, verify head and publish only allowed paths to a new branch", (t) => {
  const root = mkdtempSync(join(tmpdir(), "claude-git-"));
  const cwd = process.cwd();
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });
  process.chdir(root);
  git("init", "--bare", "--initial-branch=main", "remote.git");
  git("init", "--bare", "--initial-branch=main", "local.git");
  git(
    "--git-dir=local.git",
    "worktree",
    "add",
    "--orphan",
    "-b",
    "setup",
    "work",
  );
  process.chdir("work");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--allow-empty",
    "-m",
    "initial",
  );
  git("push", "../remote.git", "HEAD:main");
  const url = join(root, "remote");
  assert.throws(
    () => prepareGit(url, "test", "main", { head: { sha: "stale" } }, "patch"),
    /changed/,
  );
  const sha = prepareGit(url, "test", "main", null, "patch");
  const push = () =>
    publish(url, "test", sha, "patch", "Test", "test@example.com");
  assert.equal(push(), false);
  mkdirSync(".gitea");
  writeFileSync(".gitea/config", "excluded");
  git("add", ".gitea");
  writeFileSync("answer.txt", "42");
  assert.equal(push(), true);
  assert.equal(
    git("log", "-1", "--format=%an <%ae>"),
    "Test <test@example.com>",
  );
  assert.equal(
    git("--git-dir=../remote.git", "ls-tree", "--name-only", "patch"),
    "answer.txt",
  );
  assert.equal(git("--git-dir=../remote.git", "rev-parse", "main"), sha);
  assert.throws(push, /checkout change/);
});

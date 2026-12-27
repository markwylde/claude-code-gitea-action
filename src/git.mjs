import { execFileSync } from "node:child_process";

export function git(...args) {
  return execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
    encoding: "utf8",
  }).trim();
}

// Credentials exist only in the Git subprocess. Never persist them in origin.
function remote(url, token, operation, ref) {
  const auth = Buffer.from("x-access-token:" + token).toString("base64");
  execFileSync(
    "git",
    [
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "http.followRedirects=false",
      operation,
      url + ".git",
      ref,
    ],
    {
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: "http." + url + ".git.extraheader",
        GIT_CONFIG_VALUE_0: "Authorization: Basic " + auth,
      },
    },
  );
}

export function prepareGit(url, token, base, pr, branch) {
  if (git("status", "--porcelain")) throw Error("A clean checkout is required");
  if (branch.startsWith("-")) throw Error("Invalid branch");
  git("check-ref-format", "refs/heads/" + branch);
  git("check-ref-format", "refs/heads/" + base);
  remote(url, token, "fetch", "refs/heads/" + base);
  const sha = git("rev-parse", "FETCH_HEAD");
  if (pr && sha !== pr.head.sha) throw Error("PR changed during preparation");
  git("checkout", "--detach", sha);
  return sha;
}

export function publish(url, token, sha, branch, name, email) {
  if (git("rev-parse", "HEAD") !== sha)
    throw Error("Unexpected checkout change");
  // Ignore any staging performed during the session and rebuild the index.
  git("reset", "--mixed", "HEAD");
  git(
    "add",
    "-A",
    "--",
    ".",
    ...[".gitea", ".github", ".claude", ".mcp.json", ".gitmodules"].map(
      (path) => ":(exclude)" + path,
    ),
  );
  if (!git("diff", "--cached", "--name-only")) return false;
  git(
    "-c",
    "user.name=" + name,
    "-c",
    "user.email=" + email,
    "commit",
    "-m",
    "Apply Claude changes for " + branch,
  );
  remote(url, token, "push", "HEAD:refs/heads/" + branch);
  return true;
}

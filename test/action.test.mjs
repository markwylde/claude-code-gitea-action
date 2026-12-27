import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("finish updates the progress comment with the run ID and never posts a failed transcript", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "claude-action-"));
  const requests = [];
  const server = createServer(async (req, res) => {
    let payload = "";
    for await (const chunk of req) payload += chunk;
    requests.push([
      req.method,
      req.url,
      req.headers.authorization,
      JSON.parse(payload).body,
    ]);
    res.end("{}");
  });
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  const env = {
    ...process.env,
    GITEA_SERVER_URL: origin + "/git/",
    GITHUB_SERVER_URL: "https://invalid.example",
    GITHUB_REPOSITORY: "org/project",
    GITHUB_RUN_ID: "87654",
    GITHUB_RUN_NUMBER: "1",
    GITEA_TOKEN: "fixture",
    WRITE: "false",
    EXECUTION: join(dir, "log.json"),
    COMMENT: "10",
  };
  writeFileSync(
    env.EXECUTION,
    JSON.stringify([{ type: "result", subtype: "success", result: "Done" }]),
  );
  const invoke = (SUCCESS) =>
    promisify(execFile)(process.execPath, ["src/action.mjs", "finish"], {
      env: { ...env, SUCCESS },
    });
  await invoke("success");
  await assert.rejects(invoke("failure"), /Claude execution failed/);
  const link =
    "\n\n[View run](" + origin + "/git/org/project/actions/runs/87654)";
  assert.deepEqual(
    requests,
    ["Done", "Claude could not complete this request."].map((msg) => [
      "PATCH",
      "/git/api/v1/repos/org/project/issues/comments/10",
      "token fixture",
      msg + link,
    ]),
  );
});

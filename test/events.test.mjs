import test from "node:test";
import assert from "node:assert/strict";
import { trigger, authorize, checkPR, resultText } from "../src/events.mjs";

const options = { phrase: "@claude", assignee: "@bot", label: "claude" };
const bot = { login: "bot" };
const review = { content: "@claude, check this" };
for (const [event, action, payload] of [
  ["issues", "opened", { issue: { title: "@claude!" } }],
  ["issues", "opened", { issue: { assignee: bot } }],
  ["issues", "assigned", { issue: { assignees: [bot] } }],
  ["issues", "labeled", { issue: {}, label: { name: "claude" } }],
  ["issue_comment", "created", { comment: { body: "hello @claude." } }],
  [
    "pull_request",
    "review_requested",
    { pull_request: { requested_reviewers: [{ login: "claude" }] } },
  ],
  ["pull_request_review_comment", "created", { review }],
  ["pull_request_review", "reviewed", { review }],
  ["pull_request_review", "submitted", { review: { body: "@claude review" } }],
])
  test(event + " " + action + " " + JSON.stringify(payload), () => {
    assert.ok(trigger(event, { action, ...payload }, options));
  });

test("match exact mentions only, never retrigger on deleted comments or pushes", () => {
  for (const body of ["@claude2", "foo@claude", "@claude-bot", ""]) {
    assert.equal(
      trigger(
        "issue_comment",
        { action: "created", comment: { body } },
        options,
      ),
      undefined,
    );
  }
  assert.equal(
    trigger(
      "issue_comment",
      { action: "deleted", comment: { body: "@claude" } },
      options,
    ),
    undefined,
  );
  assert.equal(
    trigger(
      "pull_request",
      { action: "synchronized", pull_request: { title: "@claude" } },
      options,
    ),
    undefined,
  );
  assert.equal(trigger("push", {}, { prompt: "run tests" }), "run tests");
});
test("explicit allowlist is exclusive and does not need an admin token", async () => {
  assert.ok(await authorize("owner", "admin, Owner"));
  assert.equal(await authorize("stranger", "admin, Owner"), false);
  assert.equal(await authorize("stranger", "*"), false);
});
test("permission API failures and read-only users never grant access", async () => {
  for (const permission of ["owner", "admin", "write", "read", undefined]) {
    assert.equal(
      await authorize("user", "", async (path) => {
        assert.equal(path, "/collaborators/user/permission");
        return { permission };
      }),
      ["owner", "admin", "write"].includes(permission),
    );
  }
  await assert.rejects(
    authorize("user", "", async () => {
      throw Error("403");
    }),
    /403/,
  );
});
test("deny fork and closed PRs", () => {
  const pr = {
    state: "open",
    head: { repo: { full_name: "me/test" }, ref: "patch", sha: "abc" },
  };
  checkPR(pr, "me/test");
  assert.throws(() => checkPR(pr, "fork/test"));
  assert.throws(() => checkPR({ ...pr, state: "closed" }, "me/test"));
});
test("publish only the final successful result", () => {
  const ok = { type: "result", subtype: "success", result: "answer" };
  assert.equal(resultText([{ type: "assistant" }, ok]), "answer");
  assert.throws(() => resultText([ok, { ...ok, is_error: true }]));
  assert.throws(() => resultText([]));
});

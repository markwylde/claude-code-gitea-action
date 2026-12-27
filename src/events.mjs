export function trigger(event, payload, inputs) {
  if (inputs.prompt) return inputs.prompt;
  const { action, issue, pull_request: pr, comment, review } = payload;
  const phrase = inputs.phrase?.trim();
  const mention =
    phrase &&
    new RegExp(
      "(^|\\s)" +
        phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
        "(?=[\\s.,!?;:]|$)",
    );
  let text;
  switch (event) {
    case "issue_comment":
    case "pull_request_review_comment":
    case "pull_request_review":
      if (!["created", "submitted", "reviewed", "commented"].includes(action))
        return;
      text = comment?.body || review?.content || review?.body;
      break;
    case "issues":
    case "pull_request": {
      const item = pr || issue;
      if (!item) return;
      const assignee = inputs.assignee?.replace(/^@/, "");
      if (
        assignee &&
        ["opened", "assigned"].includes(action) &&
        [payload.assignee, item.assignee, ...(item.assignees || [])].some(
          (u) => u?.login === assignee,
        )
      )
        return "Work on the assigned task.";
      if (
        action === "labeled" &&
        inputs.label &&
        payload.label?.name === inputs.label
      )
        return "Work on the labeled task.";
      if (
        pr &&
        phrase &&
        ["opened", "review_requested"].includes(action) &&
        [payload.requested_reviewer, ...(pr.requested_reviewers || [])].some(
          (u) => u?.login === phrase.replace(/^@/, ""),
        )
      )
        return "Review this pull request.";
      if (action !== "opened") return;
      text = [item.title, item.body].join("\n");
      break;
    }
  }
  if (text && mention?.test(text)) return text;
}

export async function authorize(actor, trusted, api) {
  if (!actor || !/^[\w.-]+$/.test(actor) || /^\.+$/.test(actor)) return false;
  if (trusted?.trim())
    return trusted
      .toLowerCase()
      .split(/[,\s]+/)
      .includes(actor.toLowerCase());
  const { permission } = await api(
    "/collaborators/" + encodeURIComponent(actor) + "/permission",
  );
  return ["owner", "admin", "write"].includes(permission);
}

export function checkPR(pr, repo) {
  if (
    pr.state !== "open" ||
    pr.head?.repo?.full_name !== repo ||
    !pr.head.ref ||
    !pr.head.sha
  )
    throw Error("Only open pull requests from this repository are supported");
}

export function resultText(messages) {
  const last = messages.findLast((m) => m.type === "result");
  if (last?.subtype !== "success" || last.is_error || !last.result?.trim())
    throw Error("Claude did not return a successful answer");
  return last.result;
}

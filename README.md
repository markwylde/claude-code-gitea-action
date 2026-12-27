# Claude Code for Gitea

Mention `@claude` in a Gitea issue or pull request to ask a question, review a diff or request a change. The action posts a progress comment and updates it with Claude’s answer and a link to the run.

The v2 Gitea integration uses Node.js built-ins and Git. [Anthropic’s base action](https://github.com/anthropics/claude-code-base-action) installs and runs Claude Code. Its revision is pinned in [action.yml](action.yml).

## Try it

1. Use a Linux runner with Bash, Git, Node.js 22 or newer and access to GitHub, npm and your Claude provider. Use a fresh checkout in a dedicated job.
2. Add `CLAUDE_CODE_OAUTH_TOKEN` to your repository’s Actions secrets. Alternatively, pass `anthropic_api_key` from an Actions secret.
3. Copy [the example](examples/gitea-claude.yml) to `.gitea/workflows/claude.yml`. Set `trusted_users` to your Gitea login. For a local trial, copy `action.yml` and `src/` into a trusted repository’s `v2/` directory and use `uses: ./v2`. Keep that copy identical on every tested branch.
4. Open an issue and ask `@claude what does this project do?` The example starts in review mode. To publish edits, set `write_changes: "true"` and request a specific change.

Issue changes go to a new branch such as `claude/issue-42-1234`. PR changes go to the existing head branch. The action does not open or merge PRs. No changes means no push. Reviews appear as one discussion comment. The prompt includes the current request, issue or PR title and body, and up to 60,000 characters of PR diff.

## Post as a dedicated Gitea user

By default, comments appear under the runner account, usually `gitea-actions`. To post as `claude`, give that account access to the repository and store its personal access token as the Actions secret `CLAUDES_GITEA_KEY`. Grant only the repository and issue access needed to read the PR, post comments and push any requested edits. Add these entries under the action’s `with` block.

```yaml
gitea_token: ${{ secrets.CLAUDES_GITEA_KEY }}
claude_git_name: Claude
claude_git_email: claude@example.org
```

Use the account’s registered email. The token controls who posts comments and pushes changes. The name and email set Git commit attribution. If the secret is missing or empty, the action uses the runner token. Keep `trusted_users` limited to the humans who should be able to request work. Exclude the service account to prevent it from triggering itself.

## Trust and access

Use this only with trusted contributors, workflows, repositories and runners. Start from the default branch with checkout credential persistence disabled. Run the action last in its job. It switches the checkout to a detached commit and may leave local changes. Keep secrets out of prompts and avoid exposing the execution log as a public artifact.

- `trusted_users` is an exclusive comma-separated list of logins. It replaces the permission lookup. Include only people you trust to use Claude and the job’s credentials. The default runner token can often post comments and push branches even when Gitea refuses permission lookups.
- With no list, the action requires Gitea to report owner, admin or write access. A failed lookup stops execution. Supply `gitea_token` from a secret if the runner token lacks access. Both the actor and the PR author must qualify. Fork and closed PRs are refused.
- Trust everyone who can modify a processed branch. Authorization cannot protect a workflow that itself runs from untrusted code. Keep project secrets out of the checkout. User settings, custom tools and instructions can affect what Claude can access.
- `write_changes` defaults to true. The wrapper never pushes to the default branch and excludes top-level `.gitea`, `.github`, `.claude`, `.mcp.json` and `.gitmodules` from its commits. Other non-ignored changes may be published. Review mode disables publishing and denies Bash, Edit, Write and NotebookEdit. It is not a sandbox.

## Configuration

See [action.yml](action.yml) for the full input list and defaults.

| Input                                                          | Use                                                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `trigger_phrase`                                               | Exact mention, default `@claude`. The corresponding username also triggers a requested PR review.                                  |
| `assignee_trigger`, `label_trigger`                            | Trigger on assignment or a matching label. Label defaults to `claude`.                                                             |
| `prompt`, `direct_prompt`                                      | Run an explicit task without a mention. Authorization still applies. For push workflows, restrict branches to avoid repeated runs. |
| `base_branch`, `branch_prefix`                                 | Select the trusted issue starting point and new branch prefix.                                                                     |
| `claude_git_name`, `claude_git_email`                          | Set commit identity.                                                                                                               |
| `model`, `max_turns`, `custom_instructions`                    | Configure the session.                                                                                                             |
| `allowed_tools`, `disallowed_tools`, `claude_args`, `settings` | Pass trusted tool lists, CLI flags and settings. Never bind these to event text.                                                   |
| `use_bedrock`, `use_vertex`                                    | Use preconfigured cloud credentials with the upstream action.                                                                      |

The outputs are `branch_name` when a push completes and `execution_file` for the upstream JSON transcript.

## Upgrading from v1

Keep your v1 workflows pinned until you test v2. Add an explicit trusted list or verify your token can check access. Replace `mode: agent` with `prompt`. The old `direct_prompt` and `anthropic_model` aliases still work. Move `timeout_minutes` to the job’s `timeout-minutes`. Use workflow environment variables for `claude_env`, and upstream CLI arguments for system prompts and fallback models. Remove `override_prompt`, `additional_permissions` and `use_node_cache`. The old MCP servers, CI log tools and custom prompt templates are not included.

## Development

Run `node --test` with a current Git and Node.js 24. No dependency installation is required. When updating the base action pin, test OAuth, a review, a branch push and an unauthorized request on Gitea. Verify the upstream execution log still contains a successful result message and the SDK options reflect the requested limits.

[MIT license](LICENSE)

# Known upstream CI failures

These tests run normally. Their failures remain visible in GitHub Actions.

| Test | Reason |
| --- | --- |
| `desktop native locale detection > uses Unicode likely subtags for script-sensitive bundles` | On both `macos-latest` and `macos-15-intel`, Bun 1.4.4 maximizes `pa-PK` to `pa-Aran-PK`. The matcher compares the script with `pa-Arab-PK` and falls back to English. The failure reproduces on the unmodified OpenCode v1.19.5 merge parent (`810c0eba1a7348036f8bdf61e6632d0c36c6876c`); the same upstream test passes on Linux. [Upstream macOS results](https://github.com/lmctl-ai/lmplayer/actions/runs/53050124727) |

On Windows, `Git > clones a remote and reads checkout metadata`, `Git > fetches, checks out, and resets remote changes`, and `MoveSession > moves nested session changes without cleaning unrelated files` hit Bun's 5-second test deadline in run 53055524662. Fixture Git processes were terminated at timeout. The same workspace job had passed before the CLI-only changes.

OpenCode v1.19.5 also left MCP environment values such as `OPENAI_KEY` and `GH_PAT`, and secret command arguments, visible in debug config output.

## CI comparison for PR #1

Compared [main](https://github.com/lmctl-ai/lmplayer/actions/runs/53051207348) with [PR #1](https://github.com/lmctl-ai/lmplayer/actions/runs/53056800150). Main's Windows CLI hit its job deadline without a completed test report. Sharding exposed the Windows failures listed below. The affected Windows runtime implementations and tests are unchanged by PR #1.

| Check | Main | PR #1 | Cause |
| --- | --- | --- | --- |
| Linux `plugin.xai > loader > does not mutate caller headers and supports HeadersInit shapes` | Fails | Fails | Bun test deadline while running the loader fixture. |
| Linux `StatsCommand in-process execution > executes stats --json and outputs valid JSON` | Fails | Fails | The empty-state assertion receives two sessions. |
| Linux `SessionJobRuntime > startup preserves a live owner through child-exit finalization and reconciles a dead owner`, `tool.job > stop triggers permission ask and stops the job`, and `tool execution produces non-empty session diff (snapshot race)` | Runtime test reports a FileHandle GC error | Job and snapshot tests report FileHandle GC errors | Unclosed file handles surface during whichever test is running when Bun collects them. |
| Generated client | Fails | Fails | The committed agent type lacks the generated optional `provision` field. |
| HTTP API exerciser | Seven scenarios missing | Seven scenarios missing | Missing cases for session export and import, job list/detail/output/stop, and shutdown. |
| Windows ACP lifecycle, console export, handover, session HTTP, LSP registration, and instance bootstrap | CLI job timed out | Test timeouts | Subprocess or protocol fixtures did not complete before their individual deadlines. |
| Windows `db path`, external-directory/read permissions, `tool.git`, `tool.find`, and both `tool.linux.exec resolveWorkdir` tests | CLI job timed out | Fail | Drive-letter rejection, path normalization or separator mismatches, and an extra-root check rejecting the fixture. |
| Windows `SessionJobRuntime`, `tool.job`, and session-scoped shell identity | CLI job timed out | Fail | Background processes fail to start, finish, or produce output. The shell identity fixture shows PowerShell rejecting the quoted executable before `-e`. |
| Windows and macOS `session.compaction.process > measures organize versus summary retained context and needle retention` | Fails on macOS | Fails on Windows | The retained context exceeds the fixture's token budget. |

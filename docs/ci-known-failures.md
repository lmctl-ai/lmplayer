# Known upstream CI failures

These tests run normally. Their failures remain visible in GitHub Actions.

| Test | Reason |
| --- | --- |
| `desktop native locale detection > uses Unicode likely subtags for script-sensitive bundles` | On both `macos-latest` and `macos-15-intel`, Bun 1.4.4 maximizes `pa-PK` to `pa-Aran-PK`. The matcher compares the script with `pa-Arab-PK` and falls back to English. The failure reproduces on the unmodified OpenCode v1.19.5 merge parent (`810c0eba1a7348036f8bdf61e6632d0c36c6876c`); the same upstream test passes on Linux. [Upstream macOS results](https://github.com/lmctl-ai/lmplayer/actions/runs/53050124727) |

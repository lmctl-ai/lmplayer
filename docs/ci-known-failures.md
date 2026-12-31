# Known upstream CI failures

These tests run normally. Their failures remain visible in GitHub Actions.

| Test | Reason |
| --- | --- |
| `desktop native locale detection > uses Unicode likely subtags for script-sensitive bundles` | On `macos-latest` with Bun 1.4.4, the upstream locale matcher returns English for `pa-PK` where the test expects the Shahmukhi Punjabi bundle. The matcher and test are identical to OpenCode v1.19.5 at `810c0eba1a7348036f8bdf61e6632d0c36c6876c`. The same upstream test passes on Linux. [lmplayer macOS result](https://github.com/lmctl-ai/lmplayer/actions/runs/53042088077/job/164243821691) |

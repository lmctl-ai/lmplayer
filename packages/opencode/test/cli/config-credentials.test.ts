import { describe, expect } from "bun:test"
import { Effect } from "effect"
import path from "node:path"
import { cliIt, type OpencodeCli } from "../lib/cli-process"

const key = "fixture-api-key-value"
const header = "fixture-custom-header-value"
const nested = "fixture-nested-token-value"
const multiHeader = "fixture-array-header-value"
const original = JSON.stringify({
  $schema: "https://opencode.ai/config.json",
  provider: {
    anthropic: {
      options: { apiKey: key, timeout: 1200, headers: { "X-Custom": header, "X-Multi": [multiHeader] }, nested: { token: nested } },
    },
  },
})
const options = { apiKey: "***", timeout: 1200, headers: { "X-Custom": "***", "X-Multi": ["***"] }, nested: { token: "***" } }

function expectHidden(text: string) {
  for (const secret of [key, header, nested, multiHeader]) expect(text).not.toContain(secret)
}

function fixture(home: string, opencode: OpencodeCli) {
  const source = path.join(home, "opencode.json")
  const run = (args: string[]) =>
    opencode.spawn(args, { env: { OPENCODE_CONFIG: source, OPENCODE_CONFIG_CONTENT: "" } })
  return {
    source,
    prepare: () => Effect.promise(() => Bun.write(source, original)),
    checkSource: () => Effect.promise(async () => expect(await Bun.file(source).text()).toBe(original)),
    run,
  }
}

describe("configuration redaction on the CLI", () => {
  for (const [name, args] of [
    ["config list", ["config", "list"]],
    ["config get with no key", ["config", "get"]],
    ["config get provider", ["config", "get", "provider"]],
  ] as const) {
    cliIt.concurrent(`${name} masks nested secrets on screen and in an output file`, ({ home, opencode }) =>
      Effect.gen(function* () {
        const f = fixture(home, opencode)
        yield* f.prepare()
        const file = path.join(home, "redacted.json")
        const screen = yield* f.run([...args])
        const written = yield* f.run([...args, "-o", file])
        opencode.expectExit(screen, 0)
        opencode.expectExit(written, 0)
        const saved = yield* Effect.promise(() => Bun.file(file).text())
        for (const text of [screen.stdout, saved]) {
          expectHidden(text)
          const value = JSON.parse(text)
          expect((value.provider ?? value).anthropic.options).toEqual(options)
        }
        expectHidden(screen.stderr + written.stdout + written.stderr)
        yield* f.checkSource()
      }),
    )
  }

  cliIt.concurrent("config get hides a single key and preserves the context of custom headers", ({ home, opencode }) =>
    Effect.gen(function* () {
      const f = fixture(home, opencode)
      yield* f.prepare()
      const file = path.join(home, "value.txt")
      const screen = yield* f.run(["config", "get", "provider.anthropic.options.apiKey"])
      const written = yield* f.run(["config", "get", "provider.anthropic.options.headers.X-Custom", "-o", file])
      opencode.expectExit(screen, 0)
      opencode.expectExit(written, 0)
      expect(screen.stdout.trim()).toBe("***")
      expect(screen.stderr).toContain("This value is set")
      expect(written.stderr).toContain("This value is set")
      expect((yield* Effect.promise(() => Bun.file(file).text())).trim()).toBe("***")
      expectHidden(screen.stderr + written.stdout + written.stderr)
      yield* f.checkSource()
    }),
  )

  cliIt.concurrent("config set masks its confirmation while saving the supplied value", ({ home, opencode }) =>
    Effect.gen(function* () {
      const f = fixture(home, opencode)
      yield* f.prepare()
      const args = ["config", "set", "provider.anthropic.options.apiKey", key, "--project"]
      const screen = yield* f.run(args)
      const file = path.join(home, "confirmation.json")
      const written = yield* f.run([...args, "-o", file])
      opencode.expectExit(screen, 0)
      opencode.expectExit(written, 0)
      expect(screen.stdout).toContain('= "***"')
      expectHidden(screen.stdout + screen.stderr + written.stdout + written.stderr)
      const result = yield* Effect.promise(() => Bun.file(file).text())
      expectHidden(result)
      expect(JSON.parse(result).value).toBe("***")
      expect((yield* Effect.promise(() => Bun.file(f.source).json())).provider.anthropic.options.apiKey).toBe(key)
    }),
  )

  for (const format of ["text", "json"]) {
    cliIt.concurrent(`providers show masks ${format} details on screen and in an output file`, ({ home, opencode }) =>
      Effect.gen(function* () {
        const f = fixture(home, opencode)
        yield* f.prepare()
        const args = ["providers", "show", "anthropic", ...(format === "json" ? ["--json"] : [])]
        const file = path.join(home, "provider-details")
        const screen = yield* f.run(args)
        const written = yield* f.run([...args, "-o", file])
        opencode.expectExit(screen, 0)
        opencode.expectExit(written, 0)
        const saved = yield* Effect.promise(() => Bun.file(file).text())
        expectHidden(screen.stdout + screen.stderr + written.stdout + written.stderr + saved)
        if (format === "json") {
          for (const text of [screen.stdout, saved]) expect(JSON.parse(text).config.options).toEqual(options)
        } else {
          const masked = '"headers":{"X-Custom":"***","X-Multi":["***"]}'
          expect(screen.stdout + screen.stderr).toContain(masked)
          expect(saved).toContain(masked)
          expect(saved).toContain('"apiKey":"***"')
        }
        yield* f.checkSource()
      }),
    )
  }
})

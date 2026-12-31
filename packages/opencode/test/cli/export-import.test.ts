import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import path from "path"
import fs from "fs/promises"
import { ExportCommand, runExport } from "../../src/cli/cmd/export"
import { ImportCommand, runImport } from "../../src/cli/cmd/import"
import { cliIt } from "../lib/cli-process"
import yargs, { type Argv } from "yargs"

describe("export and import command definitions & builders", () => {
  test("ExportCommand registers export and options with aliases", () => {
    expect(ExportCommand.command).toBe("export [sessionID]")
    const builder = ExportCommand.builder as (y: Argv) => Argv<any>
    const parser = builder(yargs())
    const options = (parser as any).getOptions()
    expect(options.key.output).toBeDefined()
    expect(options.key.o).toBeDefined()
    expect(options.key.file).toBeDefined()
    expect(options.key.sanitize).toBeDefined()
    expect(options.key.s).toBeDefined()
    expect(options.key.json).toBeDefined()
  })

  test("ExportCommand parses short aliases -s and -o", async () => {
    const parsed = await yargs()
      .command({ ...ExportCommand, handler: () => {} })
      .parseAsync(["export", "ses_123", "-s", "-o", "out.json", "--json"])
    expect(parsed.sessionID).toBe("ses_123")
    expect(parsed.sanitize).toBe(true)
    expect(parsed.s).toBe(true)
    expect(parsed.output).toBe("out.json")
    expect(parsed.o).toBe("out.json")
    expect(parsed.json).toBe(true)
  })

  test("ImportCommand registers import and options with aliases", () => {
    expect(ImportCommand.command).toBe("import <file>")
    const builder = ImportCommand.builder as (y: Argv) => Argv<any>
    const parser = builder(yargs())
    const options = (parser as any).getOptions()
    expect(options.key.file).toBeDefined()
    expect(options.key.title).toBeDefined()
    expect(options.key.t).toBeDefined()
    expect(options.key.json).toBeDefined()
    expect(options.key.output).toBeDefined()
    expect(options.key.o).toBeDefined()
  })

  test("ImportCommand parses short aliases -t and -o", async () => {
    const parsed = await yargs()
      .command({ ...ImportCommand, handler: () => {} })
      .parseAsync(["import", "in.json", "-t", "My Title", "-o", "out.json", "--json"])
    expect(parsed.file).toBe("in.json")
    expect(parsed.title).toBe("My Title")
    expect(parsed.t).toBe("My Title")
    expect(parsed.output).toBe("out.json")
    expect(parsed.o).toBe("out.json")
    expect(parsed.json).toBe(true)
  })
})

describe("session export and import (CLI)", () => {
  cliIt.concurrent(
    "fails cleanly on invalid inputs and non-existent targets",
    ({ opencode }) =>
      Effect.gen(function* () {
        // Export non-existent session
        const exportRes = yield* opencode.spawn(["session", "export", "ses_missing123"])
        opencode.expectExit(exportRes, 1)
        expect(exportRes.stderr).toContain("Session not found: ses_missing123")

        // Import non-existent file
        const importRes = yield* opencode.spawn(["session", "import", "non_existent_file.json"])
        opencode.expectExit(importRes, 1)
        expect(importRes.stderr).toContain("File not found: non_existent_file.json")

        // Share URL imports are unavailable even when the URL is well-formed.
        const importUrlRes = yield* opencode.spawn(["session", "import", "https://example.com/invalid"])
        opencode.expectExit(importUrlRes, 1)
        expect(importUrlRes.stderr).toContain("Importing from share URLs is no longer supported")
      }),
    60_000,
  )

  cliIt.concurrent(
    "exports session to file with and without --json, and imports it with custom title",
    ({ home, llm, opencode }) =>
      Effect.gen(function* () {
        yield* llm.text("hello world from export test")
        const runRes = yield* opencode.run("hello export", { format: "json" })
        opencode.expectExit(runRes, 0)
        const events = opencode.parseJsonEvents(runRes.stdout)
        const sessionID = events[0]?.sessionID as string
        expect(sessionID).toBeDefined()

        // 1. Export session to file using -o
        const exportRes = yield* opencode.spawn(["session", "export", sessionID, "-o", "session-backup.json"])
        opencode.expectExit(exportRes, 0)
        expect(exportRes.stdout).toContain(`Exported session ${sessionID} to`)

        // 2. Export session with --json
        const exportJsonRes = yield* opencode.spawn([
          "session",
          "export",
          sessionID,
          "--output",
          "session-backup-json.json",
          "--json",
        ])
        opencode.expectExit(exportJsonRes, 0)
        const exportSummary = JSON.parse(exportJsonRes.stdout)
        expect(exportSummary.ok).toBe(true)
        expect(exportSummary.session_id).toBe(sessionID)
        expect(exportSummary.messages).toBeGreaterThan(0)
        expect(exportSummary.file).toContain("session-backup-json.json")

        // 3. Export session to stdout (clean JSON)
        const exportStdoutRes = yield* opencode.spawn(["session", "export", sessionID])
        opencode.expectExit(exportStdoutRes, 0)
        const parsedExport = JSON.parse(exportStdoutRes.stdout)
        expect(parsedExport.info.id).toBe(sessionID)
        expect(Array.isArray(parsedExport.messages)).toBe(true)

        // 4. Import exported file with --title and --json
        const importRes = yield* opencode.spawn([
          "session",
          "import",
          "session-backup.json",
          "--title",
          "Restored Session Title",
          "--json",
        ])
        opencode.expectExit(importRes, 0)
        const importData = JSON.parse(importRes.stdout)
        expect(importData.ok).toBe(true)
        expect(importData.id).toBe(sessionID)
        expect(importData.title).toBe("Restored Session Title")
        expect(importData.messages).toBeGreaterThan(0)

        // 5. Verify session list shows the updated title
        const lsRes = yield* opencode.spawn(["session", "ls", "--json"])
        opencode.expectExit(lsRes, 0)
        const lsData = JSON.parse(lsRes.stdout)
        const imported = lsData.find((s: any) => s.id === sessionID)
        expect(imported).toBeDefined()
        expect(imported.title).toBe("Restored Session Title")

        // 6. Verify session report works on imported session
        const reportRes = yield* opencode.spawn(["session", "report", sessionID, "--json"])
        opencode.expectExit(reportRes, 0)
        const reportData = JSON.parse(reportRes.stdout)
        expect(reportData.sessionID).toBe(sessionID)

        // 7. Import with -o output file (text mode)
        const textOutFile = path.join(home, "import-result.txt")
        const importOutRes = yield* opencode.spawn([
          "session",
          "import",
          "session-backup.json",
          "-o",
          textOutFile,
        ])
        opencode.expectExit(importOutRes, 0)
        expect(importOutRes.stdout).toContain("Wrote import result to")
        const importOutContent = yield* Effect.promise(() => fs.readFile(textOutFile, "utf-8"))
        expect(importOutContent).toContain(`Imported session: ${sessionID}`)

        // 8. Import with --output and --json
        const jsonOutFile = path.join(home, "import-result.json")
        const importJsonOutRes = yield* opencode.spawn([
          "session",
          "import",
          "session-backup.json",
          "--output",
          jsonOutFile,
          "--json",
        ])
        opencode.expectExit(importJsonOutRes, 0)
        expect(importJsonOutRes.stdout).toContain("Wrote import result to")
        const importJsonContent = yield* Effect.promise(() => fs.readFile(jsonOutFile, "utf-8"))
        const parsedImportJson = JSON.parse(importJsonContent)
        expect(parsedImportJson.ok).toBe(true)
        expect(parsedImportJson.id).toBe(sessionID)
      }),
    60_000,
  )
})

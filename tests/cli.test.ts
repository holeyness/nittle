import { describe, expect, test } from "bun:test";
import { helpFor, parseCliArgs, USAGE } from "../src/utils/cli";
import { EXIT_CANCELLED, EXIT_INTERRUPTED, EXIT_RETURNED, EXIT_STOPPED, EXIT_TAB_CLOSED } from "../src/core/waitExit";

describe("parseCliArgs", () => {
  test("defaults: working tree, random port, open browser", () => {
    expect(parseCliArgs([])).toEqual({ command: "review", spec: undefined, scope: undefined, reviewId: undefined, port: 0, open: true, wait: false, json: false, lsp: true, lspOverrides: undefined, lspAction: undefined, lspTarget: undefined, yes: false, all: false, help: false, version: false, license: false });
  });

  test("first positional arg is the ref spec", () => {
    expect(parseCliArgs(["staged"]).spec).toBe("staged");
    expect(parseCliArgs(["main..feature"]).spec).toBe("main..feature");
  });

  test("help and version flags (short + long)", () => {
    expect(parseCliArgs(["--help"]).help).toBe(true);
    expect(parseCliArgs(["-h"]).help).toBe(true);
    expect(parseCliArgs(["--version"]).version).toBe(true);
    expect(parseCliArgs(["-v"]).version).toBe(true);
    expect(parseCliArgs(["--license"]).license).toBe(true);
  });

  test("--port parses its value", () => {
    expect(parseCliArgs(["--port", "8080"]).port).toBe(8080);
    expect(parseCliArgs(["-p", "3000"]).port).toBe(3000);
  });

  test("--no-open disables the browser", () => {
    expect(parseCliArgs(["--no-open"]).open).toBe(false);
  });

  test("flags combine with a ref spec in any order", () => {
    const opts = parseCliArgs(["--no-open", "origin/main", "-p", "4000"]);
    expect(opts).toEqual({ command: "review", spec: "origin/main", scope: undefined, reviewId: undefined, port: 4000, open: false, wait: false, json: false, lsp: true, lspOverrides: undefined, lspAction: undefined, lspTarget: undefined, yes: false, all: false, help: false, version: false, license: false });
  });

  test("rejects a bad port", () => {
    expect(() => parseCliArgs(["--port"])).toThrow("--port needs a number");
    expect(() => parseCliArgs(["--port", "abc"])).toThrow("--port needs a number");
    expect(() => parseCliArgs(["--port", "70000"])).toThrow("--port needs a number");
    expect(() => parseCliArgs(["--port", "0"])).toThrow("--port needs a number");
  });

  test("rejects unknown flags and extra positionals", () => {
    expect(() => parseCliArgs(["--bogus"])).toThrow("unknown option: --bogus");
    expect(() => parseCliArgs(["a", "b"])).toThrow("unexpected argument: b");
  });

  test("parses the browse command", () => {
    expect(parseCliArgs(["browse"]).spec).toBe("browse");
    expect(parseCliArgs(["browse"]).scope).toBeUndefined();
  });

  test("browse accepts an optional path scope", () => {
    const opts = parseCliArgs(["browse", "src/"]);
    expect(opts.spec).toBe("browse");
    expect(opts.scope).toBe("src/");
  });

  test("a second positional is only allowed after browse", () => {
    expect(() => parseCliArgs(["main", "src/"])).toThrow("unexpected argument: src/");
  });

  test("usage documents browse", () => {
    expect(helpFor("review", "review")).toContain("browse [path]");
  });

  test("usage covers every option", () => {
    for (const flag of ["--port", "--no-open", "--no-lsp", "--review-id", "--version", "--license", "--help"]) {
      expect(helpFor("review", "review")).toContain(flag);
    }
  });

  test("parses a durable review id", () => {
    expect(parseCliArgs(["--review-id", "r1"]).reviewId).toBe("r1");
  });

  test("parses the sessions command", () => {
    expect(parseCliArgs(["sessions"]).command).toBe("sessions");
    expect(() => parseCliArgs(["sessions", "extra"])).toThrow("unexpected argument: extra");
  });

  test("parses the cleanup command with --yes and --all", () => {
    const opts = parseCliArgs(["cleanup", "--yes", "--all"]);
    expect(opts.command).toBe("cleanup");
    expect(opts.yes).toBe(true);
    expect(opts.all).toBe(true);
    expect(() => parseCliArgs(["cleanup", "extra"])).toThrow("unexpected argument: extra");
  });

  test("--yes and --all are rejected outside cleanup", () => {
    expect(() => parseCliArgs(["--yes"])).toThrow("unexpected argument: --yes (review accepts options only)");
    expect(() => parseCliArgs(["--all"])).toThrow("unexpected argument: --all (review accepts options only)");
    expect(() => parseCliArgs(["sessions", "--yes"])).toThrow("unexpected argument: --yes (sessions accepts options only)");
  });

  test("usage documents sessions and cleanup", () => {
    expect(USAGE).toContain("nittle sessions");
    expect(USAGE).toContain("nittle cleanup");
    expect(helpFor("cleanup")).toContain("--yes");
    expect(helpFor("cleanup")).toContain("--all");
  });

  test("help is valid after any command", () => {
    for (const command of ["sessions", "cleanup", "lsp"] as const) {
      for (const flag of ["--help", "-h"]) {
        const opts = parseCliArgs([command, flag]);
        expect(opts.help).toBe(true);
        expect(opts.command).toBe(command);
      }
    }
  });

  test("overview lists every command, common tasks, examples, and the docs footer", () => {
    for (const text of ["Common tasks", "Examples", "nittle cleanup", "nittle <command> --help", "https://nittle.dev/reference/cli/"]) {
      expect(USAGE).toContain(text);
    }
    expect(helpFor("review")).toBe(USAGE);
    expect(helpFor("review", "main")).toBe(USAGE);
    expect(helpFor("review", "review")).toContain("review a diff in the browser");
  });
});

describe("--wait flags", () => {
  test("--wait and --json parse for the review command", () => {
    const opts = parseCliArgs(["main", "--wait", "--json", "--no-open"]);
    expect(opts).toMatchObject({ spec: "main", wait: true, json: true, open: false });
  });

  test("--json without --wait is rejected, and subcommands refuse --wait", () => {
    expect(() => parseCliArgs(["--json"])).toThrow("--json needs --wait");
    expect(() => parseCliArgs(["sessions", "--wait"])).toThrow("unexpected argument: --wait");
  });

  test("review help documents the flag and every exit code", () => {
    const help = helpFor("review", "review");
    for (const text of ["--wait", "--json", "Exit codes with --wait", "  0   ", "  2   ", "  3   "]) expect(help).toContain(text);
    expect(USAGE).toContain("nittle --wait");
  });

  test("overview and --wait --help list every exit code with its value", () => {
    const codes = { EXIT_RETURNED, EXIT_CANCELLED, EXIT_TAB_CLOSED, EXIT_INTERRUPTED, EXIT_STOPPED };
    for (const help of [USAGE, helpFor("review"), helpFor("review", "review")]) {
      expect(help).toContain("Exit codes with --wait");
      for (const code of Object.values(codes)) expect(help).toMatch(new RegExp(`^  ${code} +\\S`, "m"));
    }
  });
});

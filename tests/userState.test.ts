import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readUserState, writeUserState } from "../src/core/userState";

describe("userState", () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "nittle-state-"));
  });
  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
  });

  it("returns empty state when nothing is stored", () => {
    expect(readUserState(home)).toEqual({});
  });

  it("creates ~/.nittle for a fresh home and round-trips a value", () => {
    writeUserState({ lspOverrides: { go: "gopls" } }, home);
    expect(existsSync(join(home, ".nittle", "state.json"))).toBe(true);
    expect(readUserState(home).lspOverrides).toEqual({ go: "gopls" });
  });

  it("recovers from an unparseable file as empty state", () => {
    const { writeFileSync, mkdirSync } = require("node:fs");
    mkdirSync(join(home, ".nittle"), { recursive: true });
    writeFileSync(join(home, ".nittle", "state.json"), "{ not json");
    expect(readUserState(home)).toEqual({});
  });
});

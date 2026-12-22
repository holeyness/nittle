// every flag the cli accepts and where. the parser enforces this table, and --help renders
// it, so the two cannot disagree about which flag belongs to which command.

import type { CliCommand } from "./cliVocabulary";

export interface FlagSpec {
  names: readonly string[]; // e.g. ["-p", "--port"]
  valueName?: string; // present = the flag takes a value, shown as <valueName> in help
  values?: readonly string[]; // enumerable values
  list?: boolean; // the value is a comma-separated list of those values
  description: string;
  commands: readonly CliCommand[]; // commands that accept it
  beforeSubcommand?: boolean | readonly CliCommand[]; // also valid right after the command, before any subcommand (`lsp --help`); a list limits that to those commands
}

const REVIEW_COMMANDS: readonly CliCommand[] = ["review", "show", "pr"];
const REVIEW_AND_PR: readonly CliCommand[] = ["review", "pr"];
const EVERY_COMMAND: readonly CliCommand[] = ["review", "show", "pr", "sessions", "cleanup", "lsp"];

export const FLAG_SPECS: readonly FlagSpec[] = [
  { names: ["-p", "--port"], valueName: "n", description: "serve on a fixed port (default: any free port)", commands: REVIEW_COMMANDS },
  { names: ["--no-open"], description: "don't open the browser automatically", commands: REVIEW_COMMANDS },
  { names: ["--wait"], description: "block until feedback is returned, then print the prompt on stdout", commands: REVIEW_AND_PR },
  { names: ["--json"], description: "with --wait, print the review record as JSON instead of the prompt", commands: REVIEW_AND_PR },
  { names: ["--no-lsp"], description: "start no language servers", commands: REVIEW_COMMANDS },
  { names: ["--lsp"], valueName: "lang=command", description: "use this server for one language this run; an empty command disables it (e.g. rust=rust-analyzer)", commands: REVIEW_COMMANDS },
  { names: ["--review-id"], valueName: "id", description: "open an existing durable Review Record", commands: ["review"] },
  { names: ["-v", "--version"], description: "print the installed version", commands: EVERY_COMMAND, beforeSubcommand: ["lsp"] },
  { names: ["--license"], description: "print the bundled MIT license notice", commands: EVERY_COMMAND, beforeSubcommand: ["lsp"] },
  { names: ["--yes"], description: "skip the confirmation prompt", commands: ["cleanup"] },
  { names: ["--all"], description: "also stop active (not just finished/stale) sessions", commands: ["cleanup"] },
  { names: ["-h", "--help"], description: "show help", commands: EVERY_COMMAND, beforeSubcommand: true },
];

export const findFlag = (name: string): FlagSpec | undefined => FLAG_SPECS.find((spec) => spec.names.includes(name));

// does `command` (with `subcommand` for lsp, undefined while none is chosen) accept the flag?
export function flagAccepted(spec: FlagSpec, command: CliCommand, hasSubcommands: boolean, subcommand: string | undefined): boolean {
  if (!spec.commands.includes(command)) return false;
  if (!hasSubcommands) return true;
  if (subcommand === undefined) return spec.beforeSubcommand === true || (Array.isArray(spec.beforeSubcommand) && spec.beforeSubcommand.includes(command));
  return true;
}

export const flagLabel = (spec: FlagSpec) => `${spec.names.join(", ")}${spec.valueName ? ` <${spec.valueName}>` : ""}`;

// the help options for one command, in table order.
export const optionsFor = (command: CliCommand): [string, string][] =>
  FLAG_SPECS.filter((spec) => spec.commands.includes(command)).map((spec) => [flagLabel(spec), spec.description]);

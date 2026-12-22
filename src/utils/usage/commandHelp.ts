// per-command help: the single source for both `<command> --help` and the overview.

import { PRODUCT } from "../../core/product";
import { WAIT_EXIT_HELP } from "../../core/waitExit";
import type { CliOptions } from "../cli";
import { optionsFor } from "../cliFlags";

export type HelpTopic = CliOptions["command"];

export interface CommandHelp {
  summary: string;
  usage: string[];
  details?: string[];
  options?: [flag: string, description: string][]; // derived from the flag table in cliFlags.ts
  examples: string[];
  related: HelpTopic[];
}

const n = PRODUCT.name;

export const COMMAND_HELP: Record<HelpTopic, CommandHelp> = {
  review: {
    summary: "review a diff in the browser (the default command)",
    usage: [`${n} [ref] [options]`, `${n} --wait [ref] [--json]`],
    details: [
      "Refs:",
      "  (none)            working tree vs HEAD, untracked files included",
      "  staged            staged changes only",
      "  <branch>          current branch vs <branch> (pr-style three-dot)",
      "  <ref1>..<ref2>    commit range",
      "  browse [path]     review the whole codebase (optionally scoped to a path)",
      "",
      `Comments are saved to durable Review Records under ~/${PRODUCT.dataDir}/reviews and`,
      "compile into a structured review prompt from the UI.",
      "",
      "--wait is for agents: it opens the review and blocks until the reviewer",
      "sends feedback, approves or cancels, then prints the compiled prompt on stdout.",
      "Status lines go to stderr. --json prints the review record instead.",
      "",
      ...WAIT_EXIT_HELP,
    ],
    options: optionsFor("review"),
    examples: [`${n}`, `${n} staged --no-open`, `${n} main`, `${n} browse src/`, `${n} --wait > feedback.md`],
    related: ["sessions", "cleanup"],
  },
  show: {
    summary: "review one commit against its first parent",
    usage: [`${n} show [rev] [options]`],
    details: [
      "Shows the commit's message, author and hash above the files. The same diff as",
      `\`${n} <rev>^!\`. With no rev it reviews HEAD. A root commit is compared with`,
      "the empty tree and a merge commit with its first parent.",
      "",
      "The review is pinned to the full commit hash, so reopening it later shows the",
      "same diff even after HEAD moves, as long as the commit still exists in the repo",
      "(a rebase plus gc removes it).",
    ],
    options: optionsFor("show"),
    examples: [`${n} show`, `${n} show HEAD~2`, `${n} show a1b2c3d --no-open`],
    related: ["review"],
  },
  pr: {
    summary: "review a GitHub pull request locally with full LSP (read-only fetch)",
    usage: [`${n} pr [number|url] [options]`],
    details: [
      "Fetches the PR head and fresh remote base into local refs (refs/nittle/pr-<N>{,-base})",
      "changing your checked-out branch or working tree, then opens a three-dot merge-base",
      "diff with full LSP navigation, commit history, and whole-repo search.",
    ],
    options: optionsFor("pr"),
    examples: [`${n} pr 12345`, `${n} pr https://github.com/org/repo/pull/12345`, `${n} pr`],
    related: ["review", "show"],
  },
  sessions: {
    summary: "list running review sessions (host, port, age, live/stale)",
    usage: [`${n} sessions`],
    examples: [`${n} sessions`],
    related: ["cleanup"],
  },
  cleanup: {
    summary: "stop stale sessions and finished reviews",
    usage: [`${n} cleanup [--yes] [--all]`],
    options: optionsFor("cleanup"),
    examples: [`${n} cleanup`, `${n} cleanup --all --yes`],
    related: ["sessions"],
  },
  lsp: {
    summary: "show which language server each language gets, and override it",
    usage: [`${n} lsp`, `${n} lsp set <lang> <command>`, `${n} lsp unset <lang>`],
    details: [
      "  (none)   one line per language: the server that will run, or what was tried and",
      "           how to install it. stored overrides are listed after the table",
      "  set      always use <command> for <lang>; quote it when it has arguments, and",
      '           use "" to disable the language',
      "  unset    drop the stored override",
      "",
      `Stored overrides live in ~/${PRODUCT.dataDir}/state.json. For one run only, pass`,
      `--lsp <lang>=<command> to \`${n}\` or \`${n} show\`. Commands are run directly, not`,
      "through a shell. An active Python virtualenv (VIRTUAL_ENV) is searched first.",
    ],
    options: optionsFor("lsp"),
    examples: [`${n} lsp`, `${n} lsp set python "basedpyright-langserver --stdio"`, `${n} lsp set rust ""`, `${n} lsp unset python`],
    related: ["review"],
  },
};

const commandName = (topic: HelpTopic) => (topic === "review" ? n : `${n} ${topic}`);

export function renderCommandHelp(topic: HelpTopic): string {
  const help = COMMAND_HELP[topic];
  const blocks = [`${commandName(topic)} — ${help.summary}`, ["Usage", ...help.usage.map((line) => `  ${line}`)].join("\n")];
  if (help.details) blocks.push(help.details.join("\n"));
  if (help.options) {
    const width = Math.max(...help.options.map(([flag]) => flag.length));
    blocks.push(["Options", ...help.options.map(([flag, text]) => `  ${flag.padEnd(width)}  ${text}`)].join("\n"));
  }
  blocks.push(["Examples", ...help.examples.map((line) => `  ${line}`)].join("\n"));
  blocks.push(`See also: ${help.related.map(commandName).join(", ")}  (${n} <command> --help)`);
  return blocks.join("\n\n");
}

// cli argument parsing for the nittle entry point. pure — no io, fully unit-tested.


export { USAGE, helpFor } from "./usage";
import { COMMIT_SPEC_SUFFIX } from "./commitTarget";
import { LSP_ACTIONS, type CliCommand, type LspAction } from "./cliVocabulary";
import { findFlag, flagAccepted } from "./cliFlags";
import { parseOverrideFlag, type LspOverrides } from "../core/lsp/overrides";
import { parseLspTarget, type LspTarget } from "./cliLsp";

export interface CliOptions {
  command: CliCommand;
  spec: string | undefined; // ref spec; absent = working tree vs HEAD
  scope: string | undefined; // path scope for `browse`; ignored otherwise
  reviewId: string | undefined; // durable Review Record supplied by an integration
  port: number; // 0 = any free port
  open: boolean; // open the browser once serving
  wait: boolean; // review: block until the reviewer hands off, then print the result on stdout
  json: boolean; // review --wait: print the get_review structure instead of the prompt
  lsp: boolean; // start language servers for code navigation; --no-lsp turns it off
  lspOverrides: LspOverrides | undefined; // --lsp <lang>=<command>, repeatable; "" disables the language for this run
  lspAction: LspAction | undefined; // lsp only: set or unset; absent = print the status
  lspTarget: LspTarget | undefined; // lsp set/unset: the language and its command
  yes: boolean; // cleanup: skip the confirmation prompt
  all: boolean; // cleanup: also stop active (not just finished/stale) sessions
  help: boolean;
  version: boolean;
  license: boolean;
}

const MAX_PORT = 65535;

type CommandFlag = "wait" | "json" | "yes" | "all";

// boolean flags: the option each sets. which commands accept them lives in cliFlags.ts.
const BOOLEAN_FIELDS: Record<string, CommandFlag> = {
  "--wait": "wait", "--json": "json", "--yes": "yes", "--all": "all",
};

// maps argv (already sliced past the runtime + script) into options.
// throws a user-facing message on unknown flags or a bad port.
export function parseCliArgs(argv: string[]): CliOptions {
  const args = [...argv];
  const command =
    args[0] === "show" ? "show" :
    args[0] === "pr" ? "pr" :
    args[0] === "sessions" ? "sessions" :
    args[0] === "cleanup" ? "cleanup" :
    args[0] === "lsp" ? "lsp" : "review";
  const hasSubcommands = command === "lsp";
  let subcommand: string | undefined;
  if (command === "lsp") {
    args.shift();
    if (LSP_ACTIONS.includes(args[0] as LspAction)) subcommand = args.shift(); // bare `lsp` prints the status
  } else if (command !== "review") {
    args.shift();
  }
  const opts: CliOptions = { command, spec: undefined, scope: undefined, reviewId: undefined, port: 0, open: true, wait: false, json: false, lsp: true, lspOverrides: undefined, lspAction: subcommand as LspAction | undefined, lspTarget: undefined, yes: false, all: false, help: false, version: false, license: false };
  const lspArgs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string;
    if (arg.startsWith("-")) {
      const spec = findFlag(arg);
      if (!spec) throw new Error(`unknown option: ${arg} (try --help)`);
      if (!flagAccepted(spec, opts.command, hasSubcommands, subcommand)) {
        throw new Error(`unexpected argument: ${arg} (${opts.command} accepts options only)`);
      }
    }
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "-v" || arg === "--version") opts.version = true;
    else if (arg === "--license") opts.license = true;
    else if (arg === "--no-open") opts.open = false;
    else if (arg === "--no-lsp") opts.lsp = false;
    else if (arg === "--lsp") {
      const [language, command] = parseOverrideFlag(args[++i]);
      opts.lspOverrides = { ...opts.lspOverrides, [language]: command };
    }
    else if (Object.hasOwn(BOOLEAN_FIELDS, arg)) opts[BOOLEAN_FIELDS[arg]!] = true;
    else if (arg === "--review-id") {
      const id = args[++i];
      if (!id) throw new Error("--review-id needs an id");
      opts.reviewId = id;
    }
    else if (arg === "-p" || arg === "--port") {
      const raw = args[++i];
      const port = Number(raw);
      if (!raw || !Number.isInteger(port) || port < 1 || port > MAX_PORT) {
        throw new Error(`--port needs a number between 1 and ${MAX_PORT} (got ${raw ?? "nothing"})`);
      }
      opts.port = port;
    } else if (opts.command === "lsp") {
      lspArgs.push(arg);
    } else if (opts.command !== "review" && opts.command !== "show" && opts.command !== "pr") {
      throw new Error(`unexpected argument: ${arg} (${opts.command} accepts options only)`);
    } else if (opts.spec === undefined) {
      opts.spec = arg;
    } else if (opts.command === "review" && opts.spec === "browse" && opts.scope === undefined) {
      opts.scope = arg;
    } else {
      throw new Error(`unexpected argument: ${arg} (only one ref spec, try --help)`);
    }
  }
  if (opts.command === "show") opts.spec = `${opts.spec ?? "HEAD"}${COMMIT_SPEC_SUFFIX}`;
  if (opts.command === "lsp" && !opts.help) opts.lspTarget = parseLspTarget(opts.lspAction, lspArgs);
  if (opts.json && !opts.wait) throw new Error("--json needs --wait");
  return opts;
}

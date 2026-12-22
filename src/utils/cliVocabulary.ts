// fixed command words shared by the parser and help.

export const LSP_ACTIONS = ["set", "unset"] as const;
export type LspAction = (typeof LSP_ACTIONS)[number];

export const COMMANDS = ["review", "show", "pr", "sessions", "cleanup", "lsp"] as const;
export type CliCommand = (typeof COMMANDS)[number];

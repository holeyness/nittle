// help text for the nittle cli: the overview plus per-command help.

import { PRODUCT } from "../../core/product";
import { WAIT_EXIT_HELP } from "../../core/waitExit";
import { COMMAND_HELP, renderCommandHelp, type HelpTopic } from "./commandHelp";

const TASKS: [string, string][] = [
  ["review the current changes", PRODUCT.name],
  ["review the last commit", `${PRODUCT.name} show`],
  ["block until feedback, prompt on stdout", `${PRODUCT.name} --wait`],
  ["reclaim stuck or finished reviews", `${PRODUCT.name} cleanup`],
];

const TOPICS = Object.keys(COMMAND_HELP) as HelpTopic[];
const usageLines = TOPICS.flatMap((topic) => COMMAND_HELP[topic].usage.map((line) => `  ${line}`));
const commandLines = TOPICS.map((topic) => `  ${(topic === "review" ? "(default)" : topic).padEnd(10)}  ${COMMAND_HELP[topic].summary}`);
const taskWidth = Math.max(...TASKS.map(([task]) => task.length));

export const USAGE = `${PRODUCT.name} — local git diff review with inline comments and LLM prompt export

Usage
${usageLines.join("\n")}

Commands
${commandLines.join("\n")}

Common tasks
${TASKS.map(([task, command]) => `  ${task.padEnd(taskWidth)}  ${command}`).join("\n")}

Examples
  ${PRODUCT.name} staged --no-open   review staged changes without opening a browser
  ${PRODUCT.name} main               review this branch against main
  ${PRODUCT.name} browse src/        review the whole codebase under src/

${WAIT_EXIT_HELP.join("\n")}

Run \`${PRODUCT.name} <command> --help\` for a command's options and examples.
Docs: ${PRODUCT.site}/reference/cli/`;

// a bare review (or `<ref> --help`) gets the overview; `review --help` names the review command.
export function helpFor(command: HelpTopic, spec?: string): string {
  if (command !== "review") return renderCommandHelp(command);
  return spec === "review" ? renderCommandHelp("review") : USAGE;
}

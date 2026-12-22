#!/usr/bin/env -S bun --no-env-file
// nittle cli entry point: launch a browser review.

import { join } from "node:path";
import { helpFor, parseCliArgs } from "./utils/cli";
import { resolvePrTarget } from "./utils/prTarget";
import { launchReview } from "./core/reviewLaunch";
import { currentVersion } from "./core/version";
import { installationRoot } from "./utils/installRoot";
import { runCleanupCommand, runSessionsCommand } from "./utils/sessionsCli";
import { runLspCommand } from "./utils/lspCli";
import { classifySessions } from "./core/sessions";
import { readReviewRecord } from "./core/reviewRecords";
import { PRODUCT } from "./core/product";
import { resolveLicenseText } from "./core/standalone";
import { EXIT_INTERRUPTED } from "./core/waitExit";
import { onShutdownSignals } from "./core/shutdownSignals";
import { resumeHint, runWait, stoppedExit } from "./utils/waitCli";

// ansi styling, skipped when stdout isn't a terminal.
const tty = process.stdout.isTTY === true;
const paint = (code: string) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const accent = paint(PRODUCT.accent);
const bold = paint("1");
const dim = paint("2");
const tag = `[${PRODUCT.name}]`;

function fail(message: string): never {
  console.error(`${accent(tag)} ${message}`);
  process.exit(1);
}

export async function main(): Promise<void> {
  const cwd = process.cwd();
  const productRoot = installationRoot(join(import.meta.dir, ".."));

  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  if (opts.help) return console.log(helpFor(opts.command, opts.spec));
  if (opts.version) return console.log(`${PRODUCT.name} v${currentVersion(productRoot)}`);
  if (opts.license) return console.log(resolveLicenseText(productRoot).trimEnd());
  if (opts.command === "sessions") return runSessionsCommand();
  if (opts.command === "cleanup") return runCleanupCommand({ yes: opts.yes, all: opts.all });
  if (opts.command === "lsp") return runLspCommand(opts.lspAction, opts.lspTarget);
  let prTarget: ReturnType<typeof resolvePrTarget> | undefined;
  if (opts.command === "pr") {
    try {
      prTarget = resolvePrTarget(opts.spec, cwd);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  }
  let launch;
  try {
    launch = launchReview({
      cwd,
      productRoot,
      spec: prTarget?.spec ?? opts.spec,
      scope: opts.scope,
      reviewId: opts.reviewId,
      policy: "handoff",
      port: opts.port,
      open: opts.open,
      lsp: opts.lsp,
      lspOverrides: opts.lspOverrides,
      pr: prTarget?.pr,
      refLabelOverride: prTarget?.refLabel,
      host: "cli",
    });
  } catch (err) {
    fail(err instanceof Error ? err.message : `port ${opts.port} is already in use`);
  }

  // keep the session registry tidy on ctrl+c / kill instead of leaving a dead-pid entry behind.
  let stopped = false;
  const stopSelf = () => { if (stopped) return; stopped = true; launch.stop(); };
  // while waiting, a quiet exit 0 would look like an approval, so interrupts get their own code.
  const interruptCode = opts.wait ? EXIT_INTERRUPTED : 0;
  const onInterrupt = () => {
    stopSelf();
    if (opts.wait) console.error(`${tag} ${resumeHint(launch.review.id)}`);
    process.exit(interruptCode);
  };
  if (opts.wait) launch.ctx.exitCodeOnStop = () => stoppedExit(launch.review.id, (line) => console.error(`${tag} ${line}`));
  onShutdownSignals(onInterrupt);
  process.on("exit", stopSelf);

  // with --wait stdout carries only the result, so every status line goes to stderr.
  const say = opts.wait ? console.error : console.log;
  const files = launch.diff.files.length;
  const changed = launch.diff.meta?.mode === "browse" ? "" : " changed";
  say(`${accent(tag)} ${dim(`v${currentVersion(productRoot)}`)} — reviewing ${bold(launch.diff.ref)} (${files} file${files === 1 ? "" : "s"}${changed})`);
  say(`  ${bold(launch.url)}  ${dim("(ctrl+c to stop)")}`);

  const { stale, live } = await classifySessions();
  const finished = live.filter((entry) => entry.reviewId !== launch.review.id).filter((entry) => {
    const status = readReviewRecord(entry.reviewId)?.status;
    return status === "approved" || status === "cancelled";
  });
  const staleCount = stale.length + finished.length;
  if (staleCount > 0) {
    say(`${accent(tag)} ${dim(`${staleCount} stale session${staleCount === 1 ? "" : "s"} — run ${PRODUCT.name} cleanup`)}`);
  }

  if (opts.wait) {
    const code = await runWait(launch, opts.json, (line) => console.error(`${accent(tag)} ${line}`));
    stopSelf();
    process.exit(code);
  }
}

// run when invoked directly (`bun src/index.ts` or the compiled binary's entry does it explicitly);
// the standalone build imports main after injecting its embedded assets + version first.
if (import.meta.main) await main();

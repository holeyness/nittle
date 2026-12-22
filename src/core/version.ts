import { readFileSync } from "node:fs";
import { join } from "node:path";
import { injectedVersion } from "./standalone";

// installed version: the build-time constant in the standalone binary, else package.json.
export function currentVersion(productRoot: string): string {
  const injected = injectedVersion();
  if (injected) return injected;
  try {
    const pkg = JSON.parse(readFileSync(join(productRoot, "package.json"), "utf8"));
    return String(pkg.version ?? "0.0.0");
  } catch {
    return "0.0.0";
  }
}

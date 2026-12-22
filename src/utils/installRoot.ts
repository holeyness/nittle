import { basename, dirname, resolve } from "node:path";
import { PRODUCT } from "../core/product";

export function isProductBinary(executable: string): boolean {
  return executable.toLowerCase().startsWith(PRODUCT.name);
}

// Compiled Bun executables use a virtual import.meta.dir; their real install root
// is one directory above the binary folder.
export function installationRoot(sourceRoot: string): string {
  return isProductBinary(basename(process.execPath)) ? resolve(dirname(process.execPath), "..") : resolve(sourceRoot);
}

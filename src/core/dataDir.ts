// resolves the user data directory. shared by review records, sessions, and user state.

import { homedir } from "node:os";
import { join } from "node:path";
import { PRODUCT } from "./product";
import { productEnv } from "../utils/env";

// `home` is injectable for tests.
export function homeDataDir(home = homedir()): string {
  return join(home, PRODUCT.dataDir);
}

// NITTLE_DATA_DIR wins; else the home data dir.
export function dataDir(): string {
  return productEnv("DATA_DIR") ?? homeDataDir();
}

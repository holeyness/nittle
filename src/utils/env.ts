// product env lookup: NITTLE_<name>.

import { PRODUCT } from "../core/product";

export function productEnv(name: string): string | undefined {
  return process.env[PRODUCT.envPrefix + name];
}

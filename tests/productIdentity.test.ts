import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PRODUCT } from "../src/core/product";
import { isProductBinary } from "../src/utils/installRoot";
import { USAGE } from "../src/utils/usage";

const ROOT = join(import.meta.dir, "..");
const readJson = (path: string) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

describe("product identity derives from PRODUCT", () => {
  it("is nittle", () => {
    expect(PRODUCT.name).toBe("nittle");
  });

  it("names the package bin after the product and nothing else", () => {
    expect(Object.keys(readJson("package.json").bin)).toEqual([PRODUCT.name]);
  });

  it("prints the product name in help", () => {
    expect(USAGE.startsWith(PRODUCT.name)).toBe(true);
  });

  it("recognises the product binary", () => {
    expect(isProductBinary("nittle")).toBe(true);
    expect(isProductBinary("Nittle.exe")).toBe(true);
    expect(isProductBinary("loupe")).toBe(false);
    expect(isProductBinary("bun")).toBe(false);
  });
});

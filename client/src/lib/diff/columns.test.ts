import { describe, expect, it } from "vitest";
import { widest } from "./columns";

describe("widest", () => {
  it("advances tabs to the next stop instead of counting them as one column", () => {
    expect(widest(["\tab", "1234567\tx", "short"])).toBe(10);
  });

  it("leaves room for wide characters", () => {
    expect(widest(["abc", "界界"])).toBe(4);
  });
});

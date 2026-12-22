import { test, expect, type Page } from "@playwright/test";
import { makeFixture, startPreview, stop, cleanup, gotoApp } from "./harness";

const LINES = 6000;
const EDITED = [40, 3000, 5990];
const source = (edit: boolean): string =>
  Array.from({ length: LINES }, (_, i) => (edit && EDITED.includes(i + 1) ? `const changed${i + 1} = true;` : `const value${i + 1} = ${i + 1};`)).join("\n") + "\n";
const FILES = [
  { path: "big.ts", base: source(false), work: source(true) },
  { path: "small.ts", base: "const a = 1;\n", work: "const a = 2;\n" },
];

const newLine = (page: Page, n: number) => page.locator(`.split-pane-new .diff-row[data-newline="${n}"]`);
const mountedRows = (page: Page) => page.locator(".diff-row").count();

async function withApp(page: Page, run: () => Promise<void>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fixture = makeFixture(FILES);
  const { server, url } = startPreview(fixture);
  try {
    await gotoApp(page, await url, { defaultLayout: true });
    await expect(newLine(page, EDITED[0]!)).toBeInViewport();
    await run();
  } finally {
    await stop(server);
    cleanup(fixture);
  }
}

// both panes show the same rows at the same heights
const misaligned = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const [a, b] = [".split-pane-old", ".split-pane-new"].map((pane) => [...document.querySelectorAll(`${pane} .split-line, ${pane} .split-comment-slot`)].map((el) => el.getBoundingClientRect()));
    if (!a || !b || a.length !== b.length) return -1;
    return a.filter((r, i) => Math.abs(r.top - b[i]!.top) >= 1 || Math.abs(r.height - b[i]!.height) >= 1).length;
  });

test("a large file mounts only nearby rows, and every change is still reachable", async ({ page }) => {
  await withApp(page, async () => {
    expect(await mountedRows(page)).toBeLessThan(500);
    for (const line of EDITED.slice(1)) {
      await page.keyboard.press("Alt+ArrowDown");
      await expect(newLine(page, line)).toBeInViewport();
    }
    expect(await mountedRows(page)).toBeLessThan(500);
    expect(await misaligned(page)).toBe(0);
    // the scrollbar covers the whole file
    const height = await page.locator("[data-diff-pane]").evaluate((pane) => pane.scrollHeight);
    expect(height).toBeGreaterThan(LINES * 21);
  });
});

test("an open editor and its text survive scrolling far away and back", async ({ page }) => {
  await withApp(page, async () => {
    await page.getByRole("button", { name: "Select new line 38", exact: true }).dragTo(page.getByRole("button", { name: "Select new line 42", exact: true }));
    const editor = page.getByRole("textbox", { name: "Comment text" });
    await editor.fill("half a thought");
    await page.getByRole("button", { name: "question", exact: true }).click();
    const pane = page.locator("[data-diff-pane]");
    const before = await pane.evaluate((el) => el.scrollTop);
    await pane.evaluate((el) => { el.scrollTop = 60_000; });
    await expect(newLine(page, 2880)).toBeVisible();
    await pane.evaluate((el, top) => { el.scrollTop = top; }, before);
    await expect(editor).toBeInViewport();
    await expect(editor).toHaveValue("half a thought");
    await expect(page.getByRole("button", { name: "question", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(await misaligned(page)).toBe(0);
  });
});

test("opening an editor moves both panes in the same frame", async ({ page }) => {
  await withApp(page, async () => {
    await page.evaluate(() => {
      const w = window as unknown as { __offsets: number[]; __stop: boolean };
      w.__offsets = [];
      const top = (pane: string): number => document.querySelector(`.split-pane-${pane} .diff-row[data-${pane}line="45"]`)!.getBoundingClientRect().top;
      const sample = (): void => {
        // after layout and resize observers, which is what gets painted
        const channel = new MessageChannel();
        channel.port1.onmessage = () => w.__offsets.push(Math.abs(top("old") - top("new")));
        channel.port2.postMessage(0);
        if (!w.__stop) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.getByRole("button", { name: "Comment on new line 42", exact: true }).click();
    await page.getByRole("textbox", { name: "Comment text" }).fill("one\ntwo\nthree\nfour\nfive\nsix");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const offsets = await page.evaluate(() => {
      const w = window as unknown as { __offsets: number[]; __stop: boolean };
      w.__stop = true;
      return w.__offsets;
    });
    expect(offsets.length).toBeGreaterThan(5);
    expect(Math.max(...offsets)).toBeLessThan(1);
  });
});

test("wrapped and unified layouts keep lines in place and reach the last change", async ({ page }) => {
  await withApp(page, async () => {
    await page.keyboard.press("w");
    await expect(page.locator(".wrap")).toBeVisible();
    for (let i = 0; i < 2; i++) await page.keyboard.press("Alt+ArrowDown");
    await expect(newLine(page, 5990)).toBeInViewport();
    expect(await misaligned(page)).toBe(0);
    await page.keyboard.press("w");
    await page.keyboard.press("s");
    const row = page.locator('tr.diff-row[data-newline="5990"]');
    await page.keyboard.press("Alt+ArrowUp");
    await page.keyboard.press("Alt+ArrowDown");
    await expect(row).toBeInViewport();
    expect(await mountedRows(page)).toBeLessThan(500);
    // fixed heights are what the window's arithmetic relies on
    expect(await page.locator("tr.diff-row").evaluateAll((rows) => [...new Set(rows.map((r) => r.getBoundingClientRect().height))])).toEqual([21]);
  });
});

test("Cmd+F finds a line that is not mounted", async ({ page }) => {
  await withApp(page, async () => {
    await expect(newLine(page, 4321)).toHaveCount(0);
    await page.keyboard.press("Meta+f");
    await page.getByRole("textbox", { name: "Search this file" }).fill("value4321 ");
    await page.keyboard.press("Enter");
    await expect(newLine(page, 4321)).toBeInViewport();
  });
});

test("text selected before scrolling is still there to copy", async ({ page }) => {
  await withApp(page, async () => {
    const box = (await newLine(page, 41).locator(".code-inner").boundingBox())!;
    await page.mouse.move(box.x + 2, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + 60, { steps: 4 });
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 800);
      await page.waitForTimeout(60);
    }
    await page.mouse.move(box.x + 210, box.y + 70);
    await page.mouse.up();
    const text = await page.evaluate(() => getSelection()!.toString());
    expect(text).toContain("value41 ");
    expect(text).toContain("value150 ");
  });
});

// budgets are far above what a windowed file needs (single-digit frames) and far below what
// mounting every row costs (seconds), so a slow machine passes and a regression does not.
test("switching to a large file and dragging a selection stay fast", async ({ page }) => {
  await withApp(page, async () => {
    const open = (name: string) => page.getByRole("navigation", { name: "Changed files" }).getByRole("button", { name: new RegExp(name) }).click();
    await open("small.ts");
    await expect(page.locator('[data-file-path="small.ts"]')).toBeVisible();
    await page.evaluate(() => {
      const w = window as unknown as { __long: number };
      w.__long = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) w.__long += e.duration; }).observe({ type: "longtask" });
    });
    await open("big.ts");
    await expect(newLine(page, EDITED[0]!)).toBeInViewport();
    await page.getByRole("button", { name: "Select new line 36", exact: true }).dragTo(page.getByRole("button", { name: "Select new line 50", exact: true }));
    await expect(page.locator(".split-pane-new .range-selected")).toHaveCount(15);
    expect(await page.evaluate(() => (window as unknown as { __long: number }).__long)).toBeLessThan(400);
  });
});

import { expect, test, type Locator, type Page } from "@playwright/test";
import { CONNECT_MS, dragFace, emptySpot, modelView, openApp, selectFace } from "./app.ts";

const PIN = "Pin: keep this dimension on screen";
const PINNED = "Pinned dimension: click to unpin it";

type Spot = { x: number; y: number };
type Picker = { __pliableTest: { pickAt(x: number, y: number): { kind: string; id: number } | null; model(): { faces: { id: number }[] } | null; faceToScreen(id: number): Spot | null; faceNormalOnScreen(id: number, at: Spot): Spot | null } };

const filledPin = (page: Page): Locator => page.locator(`svg g:has(> title:text-is('${PINNED}'))`);

/** One place on the canvas for every edge a click can reach now. */
async function edgeSpots(page: Page): Promise<Spot[]> {
  return page.evaluate(() => {
    const hook = (window as unknown as Picker).__pliableTest;
    const box = document.querySelector("#viewport canvas")!.getBoundingClientRect();
    const found = new Map<number, { x: number; y: number }>();
    for (let y = box.top + 4; y < box.bottom - 4; y += 6) {
      for (let x = box.left + 4; x < box.right - 4; x += 6) {
        if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") continue;
        const picked = hook.pickAt(x, y);
        if (picked?.kind === "edge" && !found.has(picked.id)) found.set(picked.id, { x, y });
      }
    }
    return [...found.values()];
  });
}

async function press(page: Page, at: Spot): Promise<void> {
  await page.mouse.move(at.x, at.y);
  await page.mouse.click(at.x, at.y);
}


/** The middle of each pin with this tooltip that a press can reach (a toolbar or panel can lie over a dimension), or of every one when `covered` is set. */
async function pinSpots(page: Page, tip: string, covered = false): Promise<Spot[]> {
  return page.evaluate(([text, all]) => {
    const out: { x: number; y: number }[] = [];
    for (const title of document.querySelectorAll("svg g > title")) {
      if (title.textContent !== text) continue;
      const box = title.parentElement!.getBoundingClientRect();
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      if (all || title.parentElement!.contains(document.elementFromPoint(at.x, at.y))) out.push(at);
    }
    return out;
  }, [tip, covered] as const);
}

/** Where the first pin with this tooltip that a press can reach is once it has stopped moving, or null when there is none. */
async function restingPin(page: Page, tip: string): Promise<Spot | null> {
  let last = JSON.stringify((await pinSpots(page, tip))[0] ?? null);
  for (let tries = 0; tries < 10; tries++) {
    await page.waitForTimeout(150);
    const now = JSON.stringify((await pinSpots(page, tip))[0] ?? null);
    if (now === last) return JSON.parse(now) as Spot | null;
    last = now;
  }
  return null;
}

async function pressPin(page: Page, tip: string): Promise<void> {
  await expect.poll(async () => (await pinSpots(page, tip)).length).toBeGreaterThan(0);
  await press(page, (await pinSpots(page, tip))[0]);
}

/** Select edges until `count` of them have been pinned, and return where each was clicked. Only an edge whose pin can be pressed is pinned. */
async function pinEdges(page: Page, count: number): Promise<Spot[]> {
  const pinned: Spot[] = [];
  for (const at of await edgeSpots(page)) {
    await press(page, at);
    const offered = await expect.poll(async () => (await pinSpots(page, PIN)).length, { timeout: 1000 }).toBe(1).then(() => true, () => false);
    if (!offered) continue;
    await pressPin(page, PIN);
    await expect(filledPin(page)).toHaveCount(pinned.push(at));
    if (pinned.length === count) return pinned;
  }
  throw new Error(`Only ${pinned.length} of ${count} edges on the sample could be pinned`);
}

const pinAnEdge = async (page: Page): Promise<Spot> => (await pinEdges(page, 1))[0];

async function clearSelection(page: Page): Promise<void> {
  await expect(async () => {
    await press(page, await emptySpot(page)); // again when the model was redrawn under the place just found
    expect((await modelView(page)).selection).toEqual([]);
  }).toPass({ timeout: 10_000 });
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000); // each test tries several edges or faces with a wait on each; a slow runner needs the room
  // Without the browser's own save dialog (which a test cannot answer) the page saves by downloading.
  await page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);
  await openApp(page);
});

test("a pinned dimension stays on screen with a filled pin, and its pin unpins it", async ({ page }) => {
  const edge = await pinAnEdge(page);
  const chosen = JSON.stringify((await modelView(page)).selection);
  await clearSelection(page);
  await expect(filledPin(page)).toHaveCount(1);
  // With anything but its edge selected a tool strip can lie over the dimension, so it is unpinned with its edge selected again. The label
  // moves beside the edge when the edge's measurement arrives, and a press aimed at where it was lands on the tool strip instead: wait for the
  // label to move and come to rest, and put the selection back on the edge if a press went astray all the same.
  await expect(async () => {
    if (JSON.stringify((await modelView(page)).selection) !== chosen) {
      await clearSelection(page);
      const unselected = JSON.stringify(await pinSpots(page, PINNED, true));
      await press(page, edge);
      await expect.poll(async () => JSON.stringify(await pinSpots(page, PINNED, true)), { timeout: 5000 }).not.toBe(unselected).catch(() => undefined);
    }
    const pin = await restingPin(page, PINNED);
    if (pin) await press(page, pin);
    await expect(filledPin(page)).toHaveCount(0, { timeout: 3000 });
  }).toPass({ timeout: 60_000 });
  await expect.poll(async () => (await pinSpots(page, PIN)).length).toBe(1);
});

test("a pinned dimension is still there after the page is loaded again", async ({ page }) => {
  await pinAnEdge(page);
  await page.reload();
  await expect(page.locator("#status")).toContainText(/\d+ faces/, { timeout: CONNECT_MS });
  await expect(filledPin(page)).toHaveCount(1);
});

test("a saved project brings its pinned dimension back when it is opened", async ({ page }) => {
  await pinAnEdge(page);
  await clearSelection(page);
  const download = page.waitForEvent("download");
  await page.locator("#menubtn").click();
  await page.locator("#saveproject").click();
  const saved = await (await download).path();
  if (!(await page.locator("#menupanel").isVisible())) await page.locator("#menubtn").click();
  await page.locator("#demo").selectOption("bracket");
  await expect(filledPin(page)).toHaveCount(0);
  await page.locator("#projectfile").setInputFiles(saved);
  await expect(filledPin(page)).toHaveCount(1);
});

/** The values the pinned dimensions show, sorted (the order they are drawn in changes with the selection). */
async function pinnedValues(page: Page): Promise<string[]> {
  return page.evaluate((text) => [...document.querySelectorAll("svg g > title")].filter((t) => t.textContent === text).map((t) => t.parentElement!.parentElement!.querySelector("text")!.textContent ?? "").sort(), PINNED);
}

test("pulling a face that a pinned dimension measures goes through, and the dimension shows the new value", async ({ page }) => {
  await page.locator("#menubtn").click();
  await page.locator("#demo").selectOption("block");
  await expect(page.locator("#status")).toContainText(/block: \d+ faces/);
  if (await page.locator("#menupanel").isVisible()) await page.locator("#menubtn").click();
  await pinEdges(page, 3); // the block's length, width and height: every face is an end of one of them
  await clearSelection(page);
  const before = await pinnedValues(page);
  expect(before).toEqual(["20", "30", "40"]);
  const face = await selectFace(page);
  await dragFace(page, face, 50);
  await expect.poll(async () => (await modelView(page)).canUndo).toBe(true);
  await clearSelection(page);
  const after = await pinnedValues(page);
  expect(after).toHaveLength(3);
  expect(after.filter((value) => !before.includes(value)), "one pinned value changed").toHaveLength(1);
  await page.locator("#undo").click();
  await expect.poll(() => pinnedValues(page)).toEqual(before);
});

/** A place to click on every curved face that can be reached now (a hole's wall, a fillet). */
async function curvedFaceSpots(page: Page): Promise<Spot[]> {
  return page.evaluate(() => {
    const hook = (window as unknown as Picker).__pliableTest;
    const out: { x: number; y: number }[] = [];
    for (const face of hook.model()?.faces ?? []) {
      const at = hook.faceToScreen(face.id);
      if (at && !hook.faceNormalOnScreen(face.id, at) && document.elementFromPoint(at.x, at.y)?.tagName === "CANVAS") out.push(at);
    }
    return out;
  });
}

test("a hole's diameter and a fillet's radius can be pinned and stay on screen", async ({ page }) => {
  const wanted = new Set(["Ø", "R"]);
  for (const at of await curvedFaceSpots(page)) {
    await press(page, at);
    const offered = await expect.poll(async () => (await pinSpots(page, PIN)).length, { timeout: 1000 }).toBe(1).then(() => true, () => false);
    await page.getByRole("button", { name: "Got it" }).click({ timeout: 500 }).catch(() => undefined);
    if (!offered) continue;
    const sign = (await page.evaluate((text) => [...document.querySelectorAll("svg g > title")].find((t) => t.textContent === text)!.parentElement!.parentElement!.querySelector("text")!.textContent ?? "", PIN))[0];
    if (!wanted.delete(sign)) continue;
    await pressPin(page, PIN);
    await expect(filledPin(page)).toHaveCount(2 - wanted.size);
    if (wanted.size === 0) break;
  }
  expect([...wanted], "both a diameter and a radius were pinned").toEqual([]);
  await clearSelection(page);
  expect((await pinnedValues(page)).map((value) => value[0]).sort()).toEqual(["R", "Ø"]);
});

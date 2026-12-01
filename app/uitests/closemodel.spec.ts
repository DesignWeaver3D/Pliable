import { expect, test } from "@playwright/test";
import { addBox, openApp } from "./app.ts";

test.beforeEach(async ({ page }) => {
  // Without the browser's own save dialog (which a test cannot answer) the page saves by downloading.
  await page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);
});

async function newProject(page: import("@playwright/test").Page): Promise<void> {
  if (!(await page.locator("#menupanel").isVisible())) await page.locator("#menubtn").click();
  await page.locator("#newproject").click();
}

test("a new project does not ask when nothing is unsaved", async ({ page }) => {
  await openApp(page);
  await newProject(page);
  await expect(page.locator("#status")).not.toContainText("bracket");
  await expect(page.locator("#close-prompt")).toHaveCount(0);
});

test("a new project asks about unsaved work: cancel keeps it, close anyway drops it", async ({ page }) => {
  await openApp(page);
  await addBox(page);
  const question = page.locator("#close-prompt");
  await newProject(page);
  await expect(question).toContainText("changes that are not saved");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(page.locator("#undo")).toBeEnabled();
  await newProject(page);
  await question.getByRole("button", { name: "Close Anyway" }).click();
  await expect(page.locator("#undo")).toBeDisabled();
  await expect(page).toHaveTitle("Pliable");
});

test("choosing Save saves the project first, then the new project opens", async ({ page }) => {
  await openApp(page);
  await addBox(page);
  await newProject(page);
  const download = page.waitForEvent("download");
  await page.locator("#close-prompt").getByRole("button", { name: "Save" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.plbl$/);
  await expect(page.locator("#undo")).toBeDisabled();
});

/** The question asked when the model is about to be closed with unsaved work (before a new project, an opened file or a
 *  sample takes its place). It is drawn in the page: the desktop app's window never shows the browser's own question boxes. */

export type CloseAnswer = "save" | "discard" | "cancel";

/** Ask whether to save the unsaved work first. Escape, or a click outside the card, cancels. */
export function askUnsaved(): Promise<CloseAnswer> {
  return new Promise((resolve) => {
    const box = document.createElement("div");
    box.id = "close-prompt";
    box.style.cssText = "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);z-index:100";
    const card = document.createElement("div");
    card.style.cssText = "background:#2b2b2b;color:#eee;padding:20px 24px;border-radius:8px;max-width:360px;font:14px sans-serif";
    const text = document.createElement("p");
    text.textContent = "The model has changes that are not saved. Save them before closing it?";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const answer = (value: CloseAnswer) => {
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      resolve(value);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      answer("cancel");
    };
    const buttons = ([["Close Anyway", "discard"], ["Cancel", "cancel"], ["Save", "save"]] as const).map(([label, value]) => {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => answer(value);
      return button;
    });
    box.onclick = (e) => {
      if (e.target === box) answer("cancel");
    };
    document.addEventListener("keydown", onKey, true);
    row.append(...buttons);
    card.append(text, row);
    box.append(card);
    document.body.append(box);
    buttons[2].focus(); // Enter or Space saves: losing the work is never the default
  });
}

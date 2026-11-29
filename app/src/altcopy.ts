/** Alt copy on the Move/Rotate/Scale gizmo: a bare tap of Alt (the detection of Push/Pull's New body and the sketch construction toggle, sketchaltpress.ts) switches Copy on,
 *  the next tap switches it off. It can be tapped before a gizmo drag, during it, or while a value is typed on the gizmo; what is on when the drag is released (or the value
 *  confirmed) is what is applied. Alt held with a mouse press is not a tap. The rule only: main.ts feeds it the key and pointer events, toolformmove.ts lights the Copy button. */
import { BareAltPress } from "./sketchaltpress.ts";
import { keyNames } from "./platform.ts";

/** The status line's words (Option on a Mac). */
export const ALT_COPY_TEXT = { on: "Alt: copy on", off: "Alt: copy off" };

/** Whether Alt taps toggle Copy now: Move/Rotate/Scale is the open tool and its Apply to row is showing (whole bodies, the whole one-body model or a kept sketch;
 *  never edges or vertices, so never for a face-deforming move either). */
export function altCopyApplies(openToolId: string | null, applyToShown: boolean): boolean {
  return openToolId === "move_body" && applyToShown;
}

/** What the page gives the toggle: whether it applies, the Apply to choice now (true is Copy), a way to set it (the row lights, the preview follows) and the status line. */
export interface AltCopyHost {
  applies(): boolean;
  current(): boolean;
  set(copy: boolean): void;
  say(text: string): void;
}

export class AltCopyToggle {
  private readonly press = new BareAltPress();
  private readonly host: AltCopyHost;

  constructor(host: AltCopyHost) {
    this.host = host;
  }

  /** A key went down: true when the event is an Alt that is ours (the caller stops the browser's menu taking the focus). */
  keyDown(key: string, repeat = false): boolean {
    this.press.down(key, repeat);
    return key === "Alt" && this.host.applies();
  }

  /** A pointer press or a wheel turn: an Alt held through it is a modifier, never a tap. */
  spoil() {
    this.press.spoil();
  }

  /** A key went up: a bare Alt press that ends here toggles Copy; returns whether the event is ours (the caller stops the menu). */
  keyUp(key: string): boolean {
    const bare = this.press.up(key);
    if (key !== "Alt" || !this.host.applies()) return false;
    if (bare) {
      const copy = !this.host.current();
      this.host.set(copy);
      this.host.say(keyNames(copy ? ALT_COPY_TEXT.on : ALT_COPY_TEXT.off));
    }
    return true;
  }
}

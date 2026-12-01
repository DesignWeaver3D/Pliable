/** Wires the pinned dimensions into the page: draws them with every mesh and sends Pin and Unpin to the core when a pin is clicked. */
import type { Dimension, DimensionOverlay } from "./dimensions.ts";
import { pinnedDimension, withPins, type PinnedEntry } from "./pinneddimview.ts";

export interface PinnedDimDeps {
  overlay: Pick<DimensionOverlay, "setExtra">;
  /** Send a request that answers with the document state (the page then shows it). */
  request(kind: string, args: Record<string, unknown>): void;
  /** The current selection as the core takes it. */
  selection(): unknown;
  /** True while pinned dimensions are not drawn (an open sketch has the view). */
  hidden(): boolean;
}

export function createPinnedDims(d: PinnedDimDeps) {
  const pin = () => d.request("pin_add", { selection: d.selection() });
  const unpin = (id: number) => d.request("pin_remove", { pin_id: id }); // never "id": that names the request itself

  /** Called with every mesh shown: draws the pinned dimensions on it. One whose face is gone is not drawn. */
  function onPinned(pinned: PinnedEntry[]) {
    d.overlay.setExtra(d.hidden() ? [] : pinned.filter((entry) => entry.intact).map((entry) => pinnedDimension(entry, unpin)));
  }

  function decorateMeasured(dims: Dimension[]): Dimension[] {
    return withPins(dims, pin, unpin);
  }

  return { onPinned, decorateMeasured };
}

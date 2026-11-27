/** When the light blue base marker of the point picker is shown: put up by a caller (`show`, kept until the caller removes it), or as the "from" point of a pick
 *  (`arm`, removed when that pick ends). Pure state; reference.ts draws it. */
export class BaseMarkerState {
  visible = false;
  private armed = false;

  /** A caller keeps a marker at a chosen point (false removes it). */
  show(on: boolean) {
    this.visible = on;
    if (!on) this.armed = false;
  }

  /** A pick starts with a "from" point: the marker shows while that pick is armed. */
  arm() {
    this.visible = true;
    this.armed = true;
  }

  /** The pick ended (a point was picked or it was cancelled): a marker it put up goes, one a caller put up stays. */
  end() {
    if (!this.armed) return;
    this.visible = false;
    this.armed = false;
  }
}

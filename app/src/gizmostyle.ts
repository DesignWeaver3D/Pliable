/** The one table of how gizmos look and feel: colors, hover and active feedback, pixel sizes, grab radii and the outline.
 *  Pure constants (no camera, no scene), so every gizmo file and the tests can load it. handlemath.ts re-exports the
 *  ones the manipulator files already import from there. */
import { AXIS_COLORS } from "./axes.ts";

// ---- Sizes (screen pixels unless noted) ----
/** Length of a handle's arm and the radius of its grab target. */
export const ARM_PX = 34;
export const GRAB_PX = 9;
/** A move arrow is this long on screen, from its anchor to the arrowhead, whatever the size of the object. */
export const MOVE_ARM_PX = 80;
/** The push/pull arrow is this many handle lengths long: its stem runs through the direction gizmo's pick icon (at 1.5) and tilt arcs and ends as far past them as it used to end off the face. */
export const PUSH_PULL_ARM_RATIO = 2.5;
/** A turn arc runs this many pixels from its center, 120 degrees of it, beyond the move arrows' tips. */
export const ARC_RADIUS_PX = 110;
/** The Move/Rotate/Scale turn arcs (handles with a span) sit this many pixels from the center, level with the move arrows' 80 pixel length. */
export const TURN_ARC_RADIUS_PX = 80;
export const ARC_HALF_SPAN = Math.PI / 3;
export const ARC_STEPS = 24;
/** A scale cube's reference length on screen: dragging it this far changes its factor by one, so the cube follows the pointer. The uniform cube is drawn this many times larger than the axis cubes. */
export const SCALE_REF_PX = 115;
export const UNIFORM_CUBE_SIZE = 1.6;
/** A rotation ring's diameter is this fraction of the shortest side of the 3D view, so it never runs off screen. */
export const RING_VIEW_FRACTION = 0.5;
/** The push/pull tilt arcs' grab radius (pixels), the sphere they lie on (in arrow lengths) and where the pick icon sits on it. */
export const TILT_GRAB_PX = 8;
export const TILT_SPHERE = 1.5;
export const TILT_ICON_AT = 1;
/** The cone head of an arrow ends this far (handle lengths) short of its line's end, so its point lands on the end. */
export const ARROW_TIP_OFFSET = 0.21;
/** The small sphere at the opening of a hole's axis line, in pixels of radius. */
export const AXIS_DOT_PX = 4;

// ---- Colors ----
export const COLOR = 0xffb347;
/** The hover color of every gizmo. */
export const COLOR_HOT = 0xffffff;
export const COLOR_TOGGLE = 0x6fd3ff;
/** The line a hole's axis handle draws from its opening to its far grip. */
export const AXIS_LINE = 0xffb347;
/** The dark outline under grips, as under the dimension lines. */
export const HANDLE_OUTLINE = 0x1b1d22;
/** Resize grips are neutral squares (orange on hover) so they never read as the colored move arrows. */
export const COLOR_RESIZE = 0xc8ccd4;
export const COLOR_RESIZE_HOT = 0xffb347;
/** A turn arc sitting on a snap angle is drawn in this color. */
export const COLOR_SNAPPED = 0x6be36b;
/** The push/pull tilt arcs: the red one swings toward the face's x axis, the green one toward its y axis. */
export const TILT_COLORS = [AXIS_COLORS.x, AXIS_COLORS.y];

// ---- Opacity, feedback ----
export const ARC_REST_OPACITY = 0.9;
export const RING_REST_OPACITY = 0.55;
export const AXIS_LINE_OPACITY = 0.9;
export const SNAP_TICK_OPACITY = 0.9;
/** Hovered and dragged handles grow by these factors. */
export const HOVER_SCALE = 1.15;
export const ACTIVE_SCALE = 1.3;
/** The dark back-face outline: its opacity and its size relative to the shape it outlines. */
export const OUTLINE_OPACITY = 0.6;
export const OUTLINE_SCALE = 1.2;

// ---- Turning and snapping ----
/** How close (degrees) a turn ring's drag must pass to a snap angle to land on it. */
export const SNAP_DEGREES = 3;
/** A turn arc whose value is this close (degrees) to a snap angle counts as sitting on it. */
export const SNAPPED_DEGREES = 0.5;

// ---- Labels ----
/** The value label every gizmo shows beside itself (the caller adds its own translate and pointer events). */
export const LABEL_CSS = "position:absolute;padding:1px 5px;border-radius:3px;background:rgba(20,20,24,.85);color:#ffd9a0;font:11px sans-serif;white-space:nowrap";
/** The outline of a label while a number is being typed. */
export const LABEL_TYPING_OUTLINE = "1px solid #ffb347";

/** Pictures placed on a plane (see core/src/pliable/images.py): where a picture's corners are, how its texture is laid on them, and the
 *  arithmetic of the two-point Scale image. Pure functions on the core's entries, so they run without a browser. */

type Vec = [number, number, number];

export interface ImageEntry {
  id: number;
  name: string;
  /** The picture's center, its plane's normal and the direction its width runs along. */
  plane: { origin: Vec; normal: Vec; xdir: Vec };
  width: number;
  height: number;
  flip_u: boolean;
  flip_v: boolean;
  locked: boolean;
  /** How solid the picture is drawn, 0.05 to 1 (older projects have none: solid). */
  opacity?: number;
  /** Content hash of the file's bytes; the bytes come from the core's `image_data`. */
  blob: string;
  ext: string;
  px: [number, number];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The picture's own axes: u along its width, v along its height (normal x u), as unit vectors. */
export function imageAxes(plane: ImageEntry["plane"]): { u: Vec; v: Vec; n: Vec } {
  const n = unit(plane.normal);
  const raw = unit(plane.xdir);
  const d = dot(raw, n);
  const u = unit([raw[0] - d * n[0], raw[1] - d * n[1], raw[2] - d * n[2]]);
  return { u, v: cross(n, u), n };
}

/** The four corners in order: bottom left, bottom right, top right, top left (left and bottom as seen with u to the right and v up). */
export function imageCorners(e: ImageEntry): Vec[] {
  const { u, v } = imageAxes(e.plane);
  const o = e.plane.origin;
  const hw = e.width / 2;
  const hh = e.height / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => [o[0] + a * u[0] + b * v[0], o[1] + a * u[1] + b * v[1], o[2] + a * u[2] + b * v[2]] as Vec);
}

/** Texture coordinates for the four corners, mirrored by the flips (a texture's (0, 0) is the picture's bottom left). */
export function imageUvs(e: ImageEntry): number[] {
  const a = e.flip_u ? 1 : 0;
  const b = e.flip_v ? 1 : 0;
  return [a, b, 1 - a, b, 1 - a, 1 - b, a, 1 - b];
}

/** A point of the model as plane coordinates from the picture's center (u along the width, v along the height). */
export function planeCoords(e: ImageEntry, point: Vec): [number, number] {
  const { u, v } = imageAxes(e.plane);
  const d: Vec = [point[0] - e.plane.origin[0], point[1] - e.plane.origin[1], point[2] - e.plane.origin[2]];
  return [dot(d, u), dot(d, v)];
}

/** Whether plane coordinates lie on the picture. */
export function onPicture(e: ImageEntry, [a, b]: [number, number], tolerance = 1e-6): boolean {
  return Math.abs(a) <= e.width / 2 + tolerance && Math.abs(b) <= e.height / 2 + tolerance;
}

/** The distance between two picked points, in model units. */
export function pickedDistance(first: [number, number], second: [number, number]): number {
  return Math.hypot(second[0] - first[0], second[1] - first[1]);
}

/** How solid a picture is drawn; the row's faint button switches between solid and this. */
export const FAINT_OPACITY = 0.4;
export function imageOpacity(e: Pick<ImageEntry, "opacity">): number {
  const value = e.opacity ?? 1;
  return Number.isFinite(value) ? Math.min(1, Math.max(0.05, value)) : 1;
}

/** The largest side of a texture the page keeps (a larger photo is drawn from a reduced copy so it fits the graphics memory). */
export const MAX_TEXTURE_SIDE = 4096;
export function textureSize(px: [number, number]): [number, number] {
  const k = Math.min(1, MAX_TEXTURE_SIDE / Math.max(px[0], px[1]));
  return [Math.max(1, Math.round(px[0] * k)), Math.max(1, Math.round(px[1] * k))];
}

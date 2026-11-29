// Pure logic of the command search: scope prefixes, keyword matching, ranking and the recently used list.

export type Scope = "tool" | "setting" | "body" | "view" | "file";

/** What each prefix typed before a colon selects. */
export const SCOPES: { prefix: string; scope: Scope; name: string }[] = [
  { prefix: "t", scope: "tool", name: "tools" },
  { prefix: "s", scope: "setting", name: "settings" },
  { prefix: "b", scope: "body", name: "bodies" },
  { prefix: "v", scope: "view", name: "view commands" },
  { prefix: "f", scope: "file", name: "files and demos" },
];

export interface Searchable {
  label: string;
  scope?: Scope;
  keywords?: string[];
  /** A tool the current selection does not fit: still listed and runnable, only sorted after equal matches that do fit. */
  nofit?: boolean;
}

/** Split "t:fil" into its scope and the text after the colon. An unknown prefix is left as plain text. */
export function parseQuery(raw: string): { scope: Scope | null; text: string } {
  const m = /^\s*([a-z]):\s*(.*)$/i.exec(raw);
  const found = m && SCOPES.find((s) => s.prefix === m[1].toLowerCase());
  return found ? { scope: found.scope, text: m![2].trim() } : { scope: null, text: raw.trim() };
}

/** Subsequence match, so "fc" finds "Fillet/Chamfer". */
export function subsequence(text: string, query: string): boolean {
  const t = text.toLowerCase();
  let at = 0;
  for (const ch of query.toLowerCase()) {
    at = t.indexOf(ch, at);
    if (at < 0) return false;
    at++;
  }
  return true;
}

/** Lower is better; null means no match. Word starts in the label beat loose letters; keywords match whole words by prefix. */
export function matchRank(item: Searchable, text: string): number | null {
  if (!text) return 0;
  const q = text.toLowerCase().replace(/_/g, " "); // tool ids such as patch_fill find "Patch fill"
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 0;
  if (label.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 1;
  if (label.includes(q)) return 2;
  if ((item.keywords ?? []).some((k) => k.toLowerCase().startsWith(q) || k.toLowerCase().split(/[^a-z0-9]+/).some((w) => w.startsWith(q)))) return 3;
  // Loose letters only for short abbreviations like "fc"; longer words must really appear.
  return q.length <= 3 && subsequence(item.label, q) ? 4 : null;
}

/** Items matching the query in the order to show them. With an empty text the recently used come first (newest first). */
export function searchItems<T extends Searchable>(items: T[], raw: string, recents: string[] = []): T[] {
  const { scope, text } = parseQuery(raw);
  const pool = scope ? items.filter((i) => i.scope === scope) : items;
  if (!text) {
    if (scope) return pool;
    const order = (i: T) => {
      const at = recents.indexOf(i.label);
      return at < 0 ? recents.length : at;
    };
    return pool.map((item, n) => ({ item, n })).sort((a, b) => order(a.item) - order(b.item) || a.n - b.n).map((x) => x.item);
  }
  return pool
    .map((item, n) => ({ item, n, rank: matchRank(item, text) }))
    .filter((x) => x.rank !== null)
    .sort((a, b) => a.rank! - b.rank! || Number(!!a.item.nofit) - Number(!!b.item.nofit) || a.n - b.n)
    .map((x) => x.item);
}

export const MAX_RECENTS = 6;

export function pushRecent(recents: string[], label: string, max = MAX_RECENTS): string[] {
  return [label, ...recents.filter((l) => l !== label)].slice(0, max);
}

const RECENT_KEY = "pliable.recentCommands";

export function loadRecents(storage: Pick<Storage, "getItem"> | null = safeStorage()): string[] {
  try {
    const raw = JSON.parse(storage?.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x: unknown): x is string => typeof x === "string").slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

export function saveRecents(recents: string[], storage: Pick<Storage, "setItem"> | null = safeStorage()) {
  try {
    storage?.setItem(RECENT_KEY, JSON.stringify(recents));
  } catch {
    /* storage can be blocked */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Search words for tools by id, so the names other programs use find the matching tool. */
const TOOL_WORDS: [RegExp, string[]][] = [
  [/fillet|round/, ["fillet", "round", "blend", "radius", "smooth edge"]],
  [/chamfer/, ["chamfer", "bevel", "break edge"]],
  [/hole|boss|counter|countersink|slot/, ["hole", "drill", "bore", "boss", "pin", "peg"]],
  [/^move_|move_body|move_hole/, ["move", "translate", "shift", "position"]],
  [/move_body/, ["rotate", "turn", "spin", "orient", "angle", "scale", "resize", "enlarge", "shrink", "grow", "size", "uniform", "non-uniform"]],
  [/rotate/, ["rotate", "turn", "spin", "angle"]],
  [/scale/, ["scale", "resize", "size", "grow", "shrink"]],
  [/push_pull|offset|stretch/, ["extrude", "push", "pull", "offset", "thicken"]],
  [/shell/, ["shell", "hollow", "thin wall"]],
  [/array|pattern/, ["array", "pattern", "copy", "repeat", "duplicate"]],
  [/mirror/, ["mirror", "symmetry", "flip"]],
  [/boolean/, ["union", "subtract", "cut", "intersect", "join", "merge"]],
  [/cut_plane/, ["cut", "split", "slice", "section"]],
  [/draft/, ["draft", "taper", "angle", "mold"]],
  [/revolve|sweep|loft/, ["revolve", "sweep", "loft", "lathe", "spin"]],
  [/^add_modes$/, ["add", "box", "cube", "cylinder", "sphere", "ball", "cone", "torus", "donut", "prism", "hexagon", "polygon", "primitive", "block"]],
  [/add_prism/, ["prism", "hexagon", "polygon", "hex", "pentagon", "octagon", "extruded polygon"]],
  [/add_/, ["add", "create", "new", "primitive", "make"]],
  [/delete_face|unify|fill_hole|remove_feature|patch/, ["delete", "remove", "defeature", "heal", "repair"]],
  [/^delete_face$/, ["remove fillet", "remove chamfer", "remove round"]],
  [/^unify$/, ["unify", "refine", "merge faces", "coplanar", "simplify"]],
  [/^patch_fill$/, ["patch fill", "patch_fill", "fill gap", "cap", "close gap", "surface"]],
  [/^bridge$/, ["bridge", "bridge edges", "join edges", "ruled surface"]],
  [/^extrude_edge$/, ["extrude edge", "edge to surface", "sweep edge", "surface from edge", "extrude curve"]],
  [/^concentric_array$/, ["concentric array", "concentric circles", "rings", "radial pattern", "polar", "circular pattern"]],
  [/^array_modes$/, ["linear array", "circular array", "concentric array", "path array", "array along path", "rings", "radial pattern", "polar", "along edge", "along curve"]],
  [/^path_array$/, ["path array", "array along path", "along edge", "along curve", "path"]],
  [/^center_between$/, ["center between", "centre between", "center hole", "middle", "halfway", "equidistant"]],
  [/^align_face$/, ["align face", "flush", "line up", "make flush", "coplanar", "level"]],
  [/^inset_face$/, ["inset", "inner outline", "offset edges", "border", "margin", "frame"]],
  [/^divide_face$/, ["divide face", "split face", "dividing line", "imprint", "score", "partition"]],
  [/^hole_editor$|^boss_editor$/, ["resize", "resize hole", "resize boss", "move", "move hole", "move boss", "fill", "fill hole", "remove", "remove hole", "remove boss", "size", "diameter", "position"]], // the tools these editors took over are found by their old names
  [/^edit_void$/, ["edit cut", "pocket", "slot", "resize cut", "cut depth", "void"]],
];

export function toolKeywords(id: string): string[] {
  return [...new Set(TOOL_WORDS.filter(([re]) => re.test(id)).flatMap(([, w]) => w))];
}

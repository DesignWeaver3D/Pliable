# Gizmos agent notes

Status: steps a to f done as a behavior-preserving refactor; every step passes the pins (app/tests/gizmopins.test.mjs, fixture app/tests/fixtures/gizmopins.json). Resume point: none, finished.

New files: gizmostyle.ts (style table), gizmoarrow.ts, gizmoarc.ts, gizmorotate.ts, gizmoscreen.ts, gizmolabel.ts, manipulatorframe.ts.

Decisions
- Pin test needs PullGizmo/MirrorArrow loadable by node: their constructor parameter properties became plain fields (same behavior).
- Push/pull arrow geometry went through the shared arrow primitive only after the pins proved identical vertices; arcs likewise.
- Not done, would change feel or numerics: rings and arcs still drag along their tangent line (true-angle drag is the owner's call); tilt arcs keep their screen-vector drag; ray-plane helpers (grid grip 1e-6, pie 1e-4, hole center dot via three.js) left apart; the typed-entry state machines of handles, grid grip and tilt arcs keep their own text rules (only the Escape rule is shared); MirrorArrow still a separate class.
- Regenerate pins only on purpose: PIN_WRITE=1 node --test tests/gizmopins.test.mjs (from app/).

# Pliable Roadmap

## Vision

Pliable is a free, open-source direct modeler designed for hobbyists, makers, students, and anyone who wants to shape solid geometry without memorizing dozens of keyboard shortcuts.

You push, pull, fillet, and reshape solids directly. There's no feature tree or parametric constraints to manage. The core use cases are quick edits to imported STEP files and fast creation of parts for 3D printing and fabrication.

**What sets Pliable apart is discoverability.** Tools appear in context based on what you've selected, every tool has a visible label and icon, and searching for a command by name always works. Keyboard shortcuts exist for speed, but nothing requires them.

## Where We Are

The original proof of concept (PyQt6 + pythonocc) is preserved as release [v0.1.0](https://github.com/DesignWeaver3D/Pliable/releases/tag/v0.1.0). Pliable was then rebuilt on the architecture below. Today it is a desktop app (portable Tauri builds) with direct editing of imported and native solids, a broad tool set, primitives, placement and transform, and constraint-based sketching. Each release's notes list what it added; this roadmap covers only what is left.

## Goal

Make parametric history unnecessary for solid modeling. History exists to remember design intent and to let you re-edit earlier operations. Pliable aims to keep intent from the geometry itself (inference while you edit, features recognized on the solid and re-editable, optional driving dimensions kept on the part), so no feature tree is needed.

## Scope

Pliable stays focused on modeling. Assemblies, technical drafting and CAM are out of scope for the foreseeable future: capable free and open-source tools already do them, and Pliable should exchange files with them well instead.

## Architecture

```
┌──────────────── Frontend (TypeScript) ────────────────┐
│  React UI: contextual toolbar, panels, command search │
│  Three.js viewport: rendering, picking, gizmos,       │
│  onscreen dimensions                                  │
└───────────────────────┬───────────────────────────────┘
          JSON + binary mesh messages (transport-agnostic)
          desktop: local WebSocket | browser: in-page channel
┌───────────────────────┴───────────────────────────────┐
│  Python core: document, undo history, selection,      │
│  tool registry, tools                                 │
│  build123d / OCP  →  OpenCASCADE (BREP kernel)        │
└───────────────────────────────────────────────────────┘
```

| Layer | Technology | Why |
|---|---|---|
| Geometry kernel | [OpenCASCADE](https://dev.opencascade.org/) | The only mature open-source BREP kernel |
| Python bindings | [OCP](https://github.com/CadQuery/OCP) + [build123d](https://github.com/gumyr/build123d) | Actively maintained, Pythonic, large CAD-scripting community |
| Viewport | [Three.js](https://threejs.org/) | The most widely used 3D library on the web; WebGL2 today, WebGPU ready |
| UI | React + TypeScript (Vite) | Largest frontend contributor pool; instant hot reload |
| Desktop app | [Tauri](https://tauri.app/) with a bundled Python process | Small, native-feeling installers on Windows, macOS, and Linux |

### Design principles

- **Python for everything except the kernel.** Geometry, tools, and application logic are Python and reload without compiling. OpenCASCADE is the only compiled dependency, installed prebuilt.
- **Tools are declarations, not UI code.** Each tool is a Python class that declares what selection it accepts, its typed parameters (distance, angle, count), and `preview()` / `commit()` methods. The frontend generates the toolbar entry, gizmos, onscreen dimensions, and input fields from that declaration. Adding a tool should take about 50 lines of Python.
- **Headless first.** Every tool can be tested with pytest without a UI, for example "push this face 5 mm, check the volume."
- **The protocol doesn't care about transport.** The frontend never talks to geometry directly, only through messages. That's what lets the same app run locally now and in a browser later.
- **Every edit is a declared, invocable action.** Anything a user can do is a tool call with typed parameters on a selection, so the same actions can be driven by the interface, by tests, by an external agent or by a script.
- **The Python core owns all geometry.** The frontend only holds display meshes and IDs for picking.

## Milestones (in order)

**Intent-preserving edits**
Edits keep the design intent of the part without a history. While you drag a face, edge or vertex, the model keeps symmetry, coaxial and coplanar relationships and tangent chains, on imported and native solids alike. Features (holes, bosses, fillets, voids, and more over time) are recognized on the geometry and stay re-editable. Optional persistent driving dimensions are attached to the part (tracked in the GitHub issues).
*Done when:* on an imported STEP part, dragging a face moves its symmetric twin, keeps coaxial holes aligned and carries tangent neighbors with it, with no dialogs and no history, and the common feature types can be re-edited after later operations.

**Interaction polish**
Finish the approachable UX: one gizmo convention across tools (arrow moves, arc rotates, cube scales), a uniform international UI vocabulary, the combined Move/Rotate/Scale gizmo including its edge form, and the most-used tool parameters as gizmos with the side panel kept for nuanced options. This runs alongside intent-preserving edits. Many-body speed also belongs here: editing must stay responsive on projects with over a hundred bodies.
*Done when:* a new user can find and use every available tool without reading documentation, and the open design discussions in `docs/progress.md` are settled.

**Hard surface modeling**
Exposed surface patches next to watertight solids: control point, weight and degree editing, blends, and boundary continuity from G0 to G3 that stays locked when upstream curves or faces change. Diagnostic views (zebra stripes, curvature comb, draft-angle shading) ship with it, because continuity cannot be judged without them. Starts after intent-preserving edits are robust.
*Done when:* two patches can be joined with a chosen continuity, which holds while one is edited, and the diagnostic views show the result.

**SubD modeling**
Subdivision surface modeling for organic forms, converting to and from the solid and surface representations.
*Done when:* a SubD form can be modeled, converted to a surface body, and used with the solid tools.

**External agent interface (MCP)**
An MCP server so an AI agent, whatever harness the user brings, can drive Pliable. Every tool is already a declared, typed invocation (a tool id, a selection and parameters), so the server mostly exposes that over the existing protocol. The new work is a read side that lets an agent refer to geometry by description instead of by numeric id (for example "the top face" or "the holes on this wall") and check its own results by measurement, and an audit that every edit, including sketch operations and imports, is reachable the same way. Starting from an AI-made or imported solid and finishing it by direct editing is the intended workflow. Whether Pliable also gets its own in-app chat is undecided.
*Done when:* an external agent can open an imported STEP part, find a face from a description, edit it with a tool, and confirm the result by measurement, with every edit it makes undoable like any other.

**Scripting (last)**
A scripting interface is committed, and planned last on purpose: the product needs enough features to attract users first. It would let a script call Pliable's tools and create new solids (with build123d) that are added as bodies. Node-graph style scripting generates very many geometry rebuilds, and some of those workloads may be beyond what OpenCASCADE can compute, so optimization work is expected alongside it. A macro recorder that replays a sequence of tool calls fits here if it proves useful.
*Done when:* decided later, once intent-preserving edits, hard surface and SubD modeling are shipped.

## Future Ideas (unordered)

- User settings: pick radii (vertex/edge hit distance), drag threshold, highlight line widths and point sizes, navigation button mapping, and the modifier-key tool bundles. Pixel-based behavior feels different on high-DPI and large monitors, so these should be adjustable and ideally scale with display pixel density.
- Browser version (not planned right now): run Pliable in a web browser, either fully client-side through WebAssembly (Pyodide with a WebAssembly build of OCP) or with a hosted Python core. Open questions if it is revived: how mature those WebAssembly builds are, and their download size and performance. The protocol is transport-agnostic so this stays possible.
- Plugin system (Python packages that register new tools)
- Additional import/export formats

## Get Involved

Pliable especially needs:

- **Frontend developers** (TypeScript, React, Three.js) for the viewport and interaction layer
- **Python / CAD developers** familiar with OpenCASCADE, OCP, or build123d
- **UX designers**, because approachable UX is the whole point
- **Direct modeling users** of other direct-modeling and CAD tools, even if you don't code, to share workflows and conventions

Before starting anything significant, comment on the relevant issue or open one. Signal active work with a draft PR or an issue comment to avoid parallel efforts colliding.

Pliable is licensed under [AGPL-3.0-or-later](LICENSE).

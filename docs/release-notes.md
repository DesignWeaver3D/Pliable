> **Alpha software. Not for serious work. Data can be lost. The interface and behavior will change rapidly without notice.**

Pliable is a direct-modeling CAD tool: open a STEP file, then push/pull faces, round edges, edit holes and more.

## Run it

1. Download the file for your system. On Windows, unzip it and keep the folder together; Pliable keeps its settings and autosaves in the `data` folder beside the program, so it can run from a USB drive. On macOS, unzip it and open `Pliable.app` (it can be moved to Applications); it keeps its settings and autosaves in `~/Library/Application Support/Pliable`. On Linux the download is a single `.AppImage` file (see below).
2. Run `Pliable.exe` on Windows, `Pliable.app` on macOS, or the AppImage file on Linux. A window opens with the app; no browser is needed.
3. Close the window to quit.

The build is **unsigned**:
- **Windows:** SmartScreen may say "Windows protected your PC". Click *More info*, then *Run anyway*. Windows 10 and 11 include the WebView2 component the window needs.
- **macOS:** Gatekeeper blocks it the first time, saying the app is damaged or cannot be opened. In Terminal, in the unzipped folder, run `xattr -cr Pliable.app` (it clears the download flag macOS checks), then open `Pliable.app`. If it is still blocked, open System Settings > Privacy & Security and click *Open Anyway* next to the message about Pliable; the button appears only just after a blocked launch. Both steps switch off a macOS safety check for this app, so only do them for a copy downloaded from the project's own releases page, and if you are not used to Terminal or unsure what the commands do, ask a developer you trust first.
- **Linux:** the AppImage is built on Ubuntu 22.04 and needs glibc 2.35 or newer (Ubuntu 22.04, Mint 21 or later, Debian 12 or a similar distribution). It uses the WebKitGTK (`libwebkit2gtk-4.1`) installed on the system and falls back to a copy bundled in the file when there is none; set `PLIABLE_BUNDLED_WEBKIT=1` to force the bundled copy if the system one misbehaves. Make the downloaded file executable with `chmod +x pliable-desktop-x86_64.AppImage`, then run `./pliable-desktop-x86_64.AppImage`. If it says FUSE is missing, install `libfuse2` (`libfuse2t64` on Ubuntu 24.04) or run it with `--appimage-extract-and-run`. It keeps its settings and autosaves in `~/.local/share/pliable`, not beside the file.

Windows is the most tested. Linux Mint 22 has been used for real modeling work but not tested in full. The macOS builds are built and start-up checked automatically. One contributor has run them and reports that they work; some bugs they found are being fixed, and the architecture (Apple Silicon or Intel) is not yet recorded.

## Changes in 0.5.0

This release is mostly interface work: a fixed top toolbar, a reorganized sketch toolbar and one combined tool for moving, turning and scaling.

**Sketch tool strip**
- The strip is centered and the tools run in one order by type: Select; Line, Arc, Ellipse Arc, Spline, Point; Rectangle, Circle, Ellipse, Slot, Polygon; Fillet, Chamfer, Offset, Trim, Extend, Split.
- The arc, rectangle and circle tools are stacked into drop lists. The Arc slot (3P Arc, Arc by Center, Tan Arc, and Tan Arc, 2 Curves), the Rectangle slot (Rectangle and Center Rectangle) and the Circle slot (Circle, 3P Circle and Tan Circle) each show the tool you used last, open a list from the caret, remember the choice and light up while any of their tools is active. The button and its caret are drawn as one split button.
- Tool names on the strip are written in title case. New sketch settings turn the drawing tool names (off by default) and the constraint tool names (on by default) on or off.
- The constraint row is reordered: Dimension, Radius, Angle, Equal, Coincident, Tangent / collinear, Symmetric, Parallel, Perpendicular, Horizontal / vertical, Midpoint, Fixed, Lock. Radius and Diameter share one split button that shows the one you used last.
- Coincident is smart: it makes a point-on-curve constraint when you pick a point and a line, circle, arc or ellipse, so the separate Point on button is gone from the row.
- New sketch keys: L arms Line, A arms the last used arc tool and steps through the arc list on repeated presses, C and R do the same for the circle and rectangle lists. Coincident moves to Shift+C and Radius to Shift+R; pressing Shift+R again right after switches the dimension it just made between Radius and Diameter in one undo step. P is Parallel, V is Vertical and Shift+P is Perpendicular. Keys you rebound stay as you set them.
- 3P Arc takes a typed radius after the second click: the pointer picks among the four arcs of that radius, Enter commits, and the radius is kept as a dimension. This replaces the separate Arc by ends and radius tool.
- New Offset tool (contributed by etjones): offsets sketch curves to one side as a copy, with a choice of corner style.

**Top toolbar and panels**
- The top strip's first row is always the same eleven tools and its second row is one of four fixed sets chosen by what is selected (nothing or bodies, faces, edges, mixed). Tools that do not fit the selection are dimmed but can still be started; they wait for a selection. The row stays on one line by showing icons only when it does not fit, and each row is centered.
- Choosing a waiting tool opens its form in the panel, and the strip lights the button of the tool shown in the panel.
- Linear, Circular, Concentric and Path arrays are one Array button with modes, and the six primitives are one Primitives button with modes (Box, Cylinder, Sphere, Cone, Torus, Prism). The mode buttons carry icons.
- The Push/Pull, Sweep and Revolve icons are redrawn.
- The overlapping bodies choice is labeled "Overlapping bodies" with the buttons Ignore and Include, and it is offered on Mirror and the array tools as well.
- Ctrl+click on the last selected item no longer applies or closes an open tool.
- Hole Editor and Boss Editor: selecting a boss's round wall opens a Boss Editor with diameter, position and a Remove section; the Hole Editor gets the same Remove, which fills the whole hole including counterbore and countersink. The older resize, move and fill hole or boss tools leave the toolbar and drawer but are still found by search.
- Shift+O switches between perspective and orthographic view, and Shift+F aligns the view to the selected face.

**Move, Rotate and Scale**
- One tool and one gizmo replace the three: arrows move, one 80 degree turn arc per axis turns by the true angle, and scale cubes scale along an axis, with a center cube for uniform scale. Two picked cubes get a combined grip, and scaling a moved or turned body along its axes works.
- Pick base point is a single click and moves the gizmo and the pivot; Clear base point undoes it.
- Apply to: Original or Copy. Copy leaves the body, adds a new body (with the same material) or copies a kept sketch. Tap Alt to toggle it, or hold Alt as you start a drag; the status line shows the state.

**Settings and menus**
- The top bar has a Box Select drop button (All, Faces, Edges, Vertices) in place of the Box Select setting and the badge at the bottom of the view.
- Copy diagnostics moved into the PLIABLE menu, as its last item.
- Button style setting: In-line (default) or Stacked, which puts a larger icon above the name on named tool buttons.
- Interface scale setting in the desktop app: a percent entry from 50 to 300 with Reset Interface Scale, applied again at startup. It has no effect in a browser tab.
- The See-through checkbox is removed from settings; the See-through button and its key are unchanged, and its opacity setting stays.

**Fixes and other**
- On macOS and Linux, Save As adds the file extension (.plbl, .step and so on) when the name you type lacks it.
- The bug report template and README explain how to attach a project file (add .zip to the name).
- More automated checks for the macOS desktop program and the 3D view (contributed by etjones).

## What to expect

Sketching is functional, with no known bugs. Large files, assemblies and multi-solid STEP files are best effort. See [known limitations](https://github.com/DesignWeaver3D/Pliable/blob/main/docs/known-limitations.md).

Found a problem? Click **Copy diagnostics** in the app and open an issue, attaching the STEP file if you can.

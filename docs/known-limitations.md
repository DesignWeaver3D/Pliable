# Known limitations (alpha)

> Alpha software. Not for serious work. Data can be lost. The interface and behavior will change rapidly without notice.

## What the alpha promises

- Runs as a portable desktop app (a native window; no browser needed). Windows is the most tested. Linux Mint 22 has been used for real modeling work but not tested in full. The macOS builds are built and start-up checked automatically. One contributor has run them and reports that they work; some bugs they found are being fixed, and the architecture (Apple Silicon or Intel) is not yet recorded. Mac testers are welcome.
- Opens and exports STEP.
- Applies the direct-editing tools to single parts of modest size.
- Autosaves your work and offers to restore it after a crash.

## Best effort

- STEP files from other CAD programs. Please attach failing files to a bug report.
- Large files. Keep STEP files under roughly 10 MB. Files up to about 27 MB (8,000+ faces) have been opened successfully, but editing them is untested beyond a few operations and can be slow or fail.
- Multi-solid files and assemblies. Tools act on the solid you select; use See-through or Focus in the bodies list to reach features that other solids cover. Stacked or overlapping solids can also make operations fail. Pliable shows a notice when you open such a file.
- Units other than millimeters.
- Surface bodies that cannot be closed on import stay in the model as open surfaces; tools cannot add material there. The import warning lists each one with its number of open loops and how many are flat.

## Not promised

- **Sketching** is functional and has no known bugs, but some sketch tools are still missing.
- Performance and UI stability.
- **Screen sizes and resolutions.** The parameters panel's width can be adjusted and the desktop app has an interface scale setting (50 to 300 percent); the rest of the interface has no handling for small windows or high-density screens yet.
- Compatibility of anything saved by this version with later versions. Export STEP to keep your work.
- **Webview differences.** The window uses the system webview: WebView2 on Windows (Chromium-based, the tested one), WebKit on macOS and WebKitGTK on Linux. The Save As dialog on Linux and macOS (added in 0.4.2) is untested on macOS. Drawing, fonts and file dialogs may differ on the last two. Running the core in a browser is a development setup, and Chrome is the only browser tried.
- Autosave protects against crashes, not against a bad edit. Undo history is capped at 50 steps.
- The portable builds are unsigned: Windows SmartScreen warns on first launch and macOS Gatekeeper blocks it until you allow it (see the release notes). Linux is built on Ubuntu 22.04 and needs glibc 2.35 or newer (Ubuntu 22.04, Linux Mint 21, Debian 12 or later). The AppImage uses the system's `libwebkit2gtk-4.1` and carries a copy of its own for systems without it; that copy has been tested only on a system that also has the library.
- Everything Pliable saves lives in the `data` folder beside the program. Moving the folder keeps your settings and autosaves; deleting it resets them.

- **The 3D view is an approximation of the exact solid.** Curves and cylinders are drawn as small flat facets, and the facets are coarser while you drag. The underlying model and STEP export are exact.

## Tool-usage counts

Pliable counts, on your computer only, how often each tool is started, committed, cancelled or fails, and where it was started from (tool strip, search, tool list, keyboard, direct drag). Only tool names and counts are kept, in memory until the core stops; no model data, file names or personal details. The counts leave your computer only if you copy the diagnostics report yourself (they are listed in its preview, and **Clear usage counts** resets them). They are used to plan the interface.

## Reporting problems

Open an issue using the bug report template. Click **Copy diagnostics** in the app first; it shows exactly what will be copied (versions, recent log lines, the last tool run, tool-usage counts) and contains no model data, file paths or personal details.

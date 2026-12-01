// Pliable desktop shell: starts the packaged geometry core, waits until it answers, then shows the app it
// serves in a native window. Portable: everything it writes goes in a `data` folder next to the program (in the user's data folder inside a Linux AppImage or a macOS app bundle).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashMap;
use std::fs::{self, File};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use tauri::webview::DownloadEvent;
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

const HOST: &str = "127.0.0.1";
const PREFERRED_PORT: u16 = 8765; // a stable port keeps the page's saved settings (browser storage is per port)
const START_TIMEOUT: Duration = Duration::from_secs(180); // a frozen core can be slow on its first launch

struct Core(Mutex<Option<Child>>);

fn program_dir() -> PathBuf {
    let mut exe = std::env::current_exe().expect("cannot locate the program");
    if cfg!(target_os = "macos") {
        // a symlink to the program (say in /usr/local/bin) must still find the app bundle it points into
        exe = fs::canonicalize(&exe).unwrap_or(exe);
    }
    exe.parent().map(Path::to_path_buf).unwrap_or_default()
}

/// Whether the program runs from `Name.app/Contents/MacOS` (a macOS app bundle).
fn in_app_bundle(dir: &Path) -> bool {
    if !cfg!(target_os = "macos") {
        return false;
    }
    let contents = dir.parent();
    dir.file_name().is_some_and(|name| name == "MacOS")
        && contents
            .and_then(Path::file_name)
            .is_some_and(|name| name == "Contents")
        && contents
            .and_then(Path::parent)
            .and_then(Path::extension)
            .is_some_and(|ext| ext == "app")
}

/// The frozen core: `core/pliable` next to the program (in `Contents/Resources` inside a macOS app bundle, where only
/// signed code may sit beside the program), or the path in PLIABLE_CORE (for development).
fn core_program(dir: &Path) -> PathBuf {
    if let Some(path) = std::env::var_os("PLIABLE_CORE") {
        return PathBuf::from(path);
    }
    let base = match dir.parent() {
        Some(contents) if in_app_bundle(dir) => contents.join("Resources"),
        _ => dir.to_path_buf(),
    };
    base.join("core").join(if cfg!(windows) {
        "pliable.exe"
    } else {
        "pliable"
    })
}

/// Where the program writes: a `data` folder next to it, except inside a Linux AppImage (its own folder is read-only
/// and goes away when the program ends), where it is `pliable` in the user's data folder, and inside a macOS app bundle
/// (which may run from a read-only copy), where it is `Pliable` in the user's Application Support folder.
fn data_root(dir: &Path) -> PathBuf {
    if in_app_bundle(dir) {
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("Pliable");
        }
    }
    if std::env::var_os("APPIMAGE").is_some() {
        let base = std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME")
                    .map(|home| PathBuf::from(home).join(".local").join("share"))
            });
        if let Some(base) = base {
            return base.join("pliable");
        }
    }
    dir.join("data")
}

fn pick_port() -> u16 {
    // PLIABLE_PORT fixes the port (the packaged-app smoke test needs to know it)
    if let Some(port) = std::env::var("PLIABLE_PORT")
        .ok()
        .and_then(|text| text.parse().ok())
    {
        return port;
    }
    for candidate in [PREFERRED_PORT, 0] {
        if let Ok(listener) = TcpListener::bind((HOST, candidate)) {
            if let Ok(addr) = listener.local_addr() {
                return addr.port();
            }
        }
    }
    PREFERRED_PORT
}

fn start_core(dir: &Path, port: u16) -> Result<Child, String> {
    let program = core_program(dir);
    if !program.is_file() {
        return Err(format!(
            "The geometry core was not found at {}.",
            program.display()
        ));
    }
    let data = data_root(dir);
    fs::create_dir_all(&data).map_err(|e| format!("Cannot create {}: {e}", data.display()))?;
    let log = File::create(data.join("core.log"))
        .map_err(|e| format!("Cannot write the core log: {e}"))?;
    let log_err = log.try_clone().map_err(|e| e.to_string())?;
    let mut command = Command::new(&program);
    command
        .args(["--no-browser", "--host", HOST, "--port", &port.to_string()])
        .env("PLIABLE_SHELL", env!("CARGO_PKG_VERSION")) // the diagnostics report says it runs in the desktop window
        .env("PLIABLE_DATA", data.join("core")) // autosave and other saved files stay with the portable folder
        .current_dir(program.parent().unwrap_or(dir))
        .stdin(Stdio::null())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(log_err));
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: the core's console stays hidden
    }
    command
        .spawn()
        .map_err(|e| format!("Cannot start the geometry core: {e}"))
}

fn show_error(window: &WebviewWindow, message: &str) {
    let text = js_string(message);
    let _ = window.eval(&format!(
        "var m=document.getElementById('msg');if(m){{m.className='error';m.textContent={text};}}"
    ));
}

/// A JavaScript string literal for `message`.
fn js_string(message: &str) -> String {
    let mut out = String::from("\"");
    for c in message.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => {}
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// The script that loads the core's page in place of the loading page, so the loading page is not left in the window's
/// history: a key or gesture that goes back (Backspace in the macOS webview) then has nothing to return to.
fn open_page_script(port: u16) -> String {
    format!("location.replace({})", js_string(&format!("http://{HOST}:{port}/")))
}

/// Wait for the core to accept connections, then load its page; report a core that exits or never starts.
fn open_when_ready(app: tauri::AppHandle, window: WebviewWindow, port: u16) {
    std::thread::spawn(move || {
        let address: SocketAddr = format!("{HOST}:{port}").parse().expect("valid address");
        let started = Instant::now();
        loop {
            if TcpStream::connect_timeout(&address, Duration::from_millis(300)).is_ok() {
                if let Err(e) = window.eval(&open_page_script(port)) {
                    show_error(&window, &format!("Cannot open the app: {e}"));
                }
                return;
            }
            let core = app.state::<Core>();
            let exited = match core.0.lock().unwrap().as_mut() {
                Some(child) => child
                    .try_wait()
                    .ok()
                    .flatten()
                    .map(|status| status.to_string()),
                None => Some("not started".into()),
            };
            if let Some(status) = exited {
                show_error(&window, &format!("The geometry core stopped before it was ready ({status}). See core.log in the data folder."));
                return;
            }
            if started.elapsed() > START_TIMEOUT {
                show_error(
                    &window,
                    "The geometry core did not start in time. See core.log in the data folder.",
                );
                return;
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    });
}

/// Set in the page before it loads, where the shell saves the page's downloads: the page then waits for `report_download`
/// before it takes a file as saved (shellsave.ts).
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
const SHELL_SAVES_SCRIPT: &str = "window.__pliableShellSaves = true;";

/// Tell the page whether the download it started under `name` was written to the place the person chose.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn report_download(webview: &tauri::Webview, name: &str, saved_as: Option<&Path>) {
    let saved = saved_as.is_some();
    let written = saved_as
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .map_or("null".to_string(), js_string);
    let _ = webview.eval(&format!(
        "window.__pliableDownloadSaved&&window.__pliableDownloadSaved({},{saved},{written})",
        js_string(name)
    ));
}

/// Temporary files of downloads in progress, by download address (macOS does not say where a finished download went).
fn pending_downloads() -> &'static Mutex<HashMap<String, PathBuf>> {
    static PENDING: OnceLock<Mutex<HashMap<String, PathBuf>>> = OnceLock::new();
    PENDING.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Where downloads wait for their Save As dialog: one folder in the system's temporary folder, holding a folder per download.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn downloads_root() -> PathBuf {
    std::env::temp_dir().join("pliable-downloads")
}

/// How long a download's temporary folder may stay before a later run clears it away.
const OLD_DOWNLOAD: Duration = Duration::from_secs(24 * 60 * 60);

/// A folder of its own for one download, under `root`. The window will not write a download over an existing file, so a
/// file left by a run that ended mid-save must never be in the way, nor another download of the same name. The first
/// call of a run also clears away what earlier runs left behind.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn new_download_folder(root: &Path) -> PathBuf {
    static CLEARED: std::sync::Once = std::sync::Once::new();
    static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    CLEARED.call_once(|| remove_old_downloads(root, std::time::SystemTime::now(), OLD_DOWNLOAD));
    let started = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let number = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    root.join(format!("{}-{started}-{number}", std::process::id()))
}

/// Remove everything in `root` last changed more than `age` before `now`. Newer entries stay: another copy of the
/// program may be in the middle of a save.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn remove_old_downloads(root: &Path, now: std::time::SystemTime, age: Duration) {
    let Ok(entries) = fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        let changed = entry.metadata().and_then(|m| m.modified()).ok();
        if changed.is_some_and(|at| now.duration_since(at).is_ok_and(|since| since > age)) {
            let path = entry.path();
            let _ = if path.is_dir() {
                fs::remove_dir_all(&path)
            } else {
                fs::remove_file(&path)
            };
        }
    }
}

/// `target` with the extension of the downloaded file `temp` added when the person left it off in the Save As dialog
/// (the dialog has no file-type filter, so nothing else adds it). A name that already ends in it, in any case, stays.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn with_download_extension(target: PathBuf, temp: &Path) -> PathBuf {
    let Some(ext) = temp.extension().filter(|e| !e.is_empty()) else {
        return target;
    };
    let has_it = target
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(ext));
    if has_it {
        return target;
    }
    let mut name = target.into_os_string();
    name.push(".");
    name.push(ext);
    PathBuf::from(name)
}

/// The project file the shell wrote last, and the project file name the page's title shows now.
#[derive(Default)]
struct CurrentFile {
    titled: Mutex<Option<String>>,
    written: Mutex<Option<PathBuf>>,
}

/// Whether a path names a project file.
fn is_project(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("plbl"))
}

/// Where the downloaded project `temp` is saved without asking: over the project file the shell wrote last, when the
/// page's title names that same file (`titled`) and its folder is still there. The page's title names a file only after
/// the shell reported writing the model to it, and loses the name for Save As and when another model is opened (a file
/// opened in the page could be another file of the same name); then the person is asked.
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn save_in_place(temp: &Path, titled: Option<&str>, written: Option<&Path>) -> Option<PathBuf> {
    let written = written?;
    let name = written.file_name()?.to_str()?;
    let same = is_project(temp) && titled == Some(name);
    (same && written.parent().is_some_and(Path::is_dir)).then(|| written.to_path_buf())
}

/// Saving a file from the page is a download. The Linux and macOS windows drop downloads that have no handler, so each
/// one goes to a temporary file first and, when it has arrived, a Save As dialog asks where to keep it (cancelling discards it).
/// A project that already has a file is written over it without the dialog (`save_in_place`).
#[cfg_attr(not(any(target_os = "linux", target_os = "macos")), allow(dead_code))]
fn save_download(webview: tauri::Webview, event: DownloadEvent<'_>) -> bool {
    match event {
        DownloadEvent::Requested { url, destination } => {
            let name = destination
                .file_name()
                .map(|n| n.to_os_string())
                .unwrap_or_else(|| "pliable-file".into());
            *destination = new_download_folder(&downloads_root()).join(name);
            if let Some(folder) = destination.parent() {
                let _ = fs::create_dir_all(folder);
            }
            pending_downloads()
                .lock()
                .unwrap()
                .insert(url.to_string(), destination.clone());
            true
        }
        DownloadEvent::Finished { url, path, success } => {
            let remembered = pending_downloads().lock().unwrap().remove(url.as_str());
            let Some(temp) = path.or(remembered) else {
                return true;
            };
            let name = temp
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or_default()
                .to_string();
            if !success {
                let _ = fs::remove_file(&temp);
                report_download(&webview, &name, None);
                return true;
            }
            let app = webview.app_handle().clone();
            let written = app.state::<CurrentFile>().written.lock().unwrap().clone();
            let titled = app.state::<CurrentFile>().titled.lock().unwrap().clone();
            if let Some(target) = save_in_place(&temp, titled.as_deref(), written.as_deref()) {
                match fs::copy(&temp, &target) {
                    Ok(_) => {
                        let _ = fs::remove_file(&temp);
                        report_download(&webview, &name, Some(&target));
                        return true;
                    }
                    // Not writable any more: ask where to save instead.
                    Err(e) => eprintln!("Cannot save {}: {e}", target.display()),
                }
            }
            let mut dialog = app.dialog().file();
            if !name.is_empty() {
                dialog = dialog.set_file_name(&name);
            }
            // A project is offered the folder of the project file written last.
            if let Some(folder) = written.as_deref().and_then(Path::parent) {
                if is_project(&temp) && folder.is_dir() {
                    dialog = dialog.set_directory(folder);
                }
            }
            // The shell's own tests start the dialog in a folder of theirs, so they never write among a person's files.
            if let Some(folder) = std::env::var_os("PLIABLE_SAVE_DIR") {
                dialog = dialog.set_directory(folder);
            }
            dialog.save_file(move |chosen| {
                let mut saved = None;
                if let Some(target) = chosen.and_then(|p| p.into_path().ok()) {
                    let target = with_download_extension(target, &temp);
                    match fs::copy(&temp, &target) {
                        Ok(_) => saved = Some(target),
                        Err(e) => eprintln!("Cannot save {}: {e}", target.display()),
                    }
                }
                let _ = fs::remove_file(&temp);
                if let Some(target) = saved.as_deref().filter(|t| is_project(t)) {
                    *app.state::<CurrentFile>().written.lock().unwrap() =
                        Some(target.to_path_buf());
                }
                report_download(&webview, &name, saved.as_deref());
            });
            true
        }
        _ => true,
    }
}

/// The page puts this before its title while the model has unsaved work (`UNSAVED_MARK` in the page's unsaved.ts).
const UNSAVED_MARK: &str = "\u{2022} ";

/// What the shell knows about leaving: whether the page reports unsaved work, whether the question is on screen,
/// and whether the person has already agreed to quit.
#[derive(Default)]
struct Leaving {
    unsaved: AtomicBool,
    asking: AtomicBool,
    agreed: AtomicBool,
}

/// Whether a page title says the model has unsaved work.
fn title_says_unsaved(title: &str) -> bool {
    title.starts_with(UNSAVED_MARK)
}

/// The page puts this between the project file's name and the rest of its title (`TITLE_SEPARATOR` in the page's unsaved.ts).
const TITLE_SEPARATOR: &str = " - ";

/// The project file name a page title shows, if it shows one.
fn title_project(title: &str) -> Option<&str> {
    let rest = title.strip_prefix(UNSAVED_MARK).unwrap_or(title);
    let (name, _) = rest.rsplit_once(TITLE_SEPARATOR)?;
    (!name.is_empty()).then_some(name)
}

/// The window's title: the program's name and version, after the project file's name when the model has one.
fn window_title(project: Option<&str>) -> String {
    let program = concat!("Pliable ", env!("CARGO_PKG_VERSION"), " (alpha)");
    match project {
        Some(name) => format!("{name}{TITLE_SEPARATOR}{program}"),
        None => program.to_string(),
    }
}

/// Whether closing or quitting must wait for the person's answer. When it must, the question is shown (once); agreeing quits.
fn must_ask_before_leaving(app: &tauri::AppHandle) -> bool {
    let leaving = app.state::<Leaving>();
    if leaving.agreed.load(Ordering::SeqCst) || !leaving.unsaved.load(Ordering::SeqCst) {
        return false;
    }
    if !leaving.asking.swap(true, Ordering::SeqCst) {
        let handle = app.clone();
        let mut question = app
            .dialog()
            .message("The model has changes that are not saved. Quit without saving?")
            .title("Pliable")
            .buttons(MessageDialogButtons::OkCancelCustom(
                "Quit".into(),
                "Cancel".into(),
            ));
        // On the window itself: a question with no window was never shown when the program was not in front,
        // and then could not be asked again.
        if let Some(window) = app.get_webview_window("main") {
            question = question.parent(&window);
        }
        question.show(move |quit| {
            let leaving = handle.state::<Leaving>();
            leaving.asking.store(false, Ordering::SeqCst);
            if quit {
                leaving.agreed.store(true, Ordering::SeqCst);
                handle.exit(0);
            }
        });
    }
    true
}

/// On macOS the Quit menu item (and its shortcut) ends the program at once, with no event the shell could answer. It is
/// replaced by an item of the shell's own that asks the same question as closing the window.
#[cfg(target_os = "macos")]
fn ask_on_menu_quit(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, MenuItemKind};
    const QUIT_ITEM: &str = "quit";
    let menu = Menu::default(app)?;
    if let Some(MenuItemKind::Submenu(first)) = menu.items()?.into_iter().next() {
        for item in first.items()? {
            if let MenuItemKind::Predefined(predefined) = &item {
                if predefined.text()?.starts_with("Quit") {
                    first.remove(predefined)?;
                }
            }
        }
        first.append(&MenuItem::with_id(
            app,
            QUIT_ITEM,
            "Quit Pliable",
            true,
            Some("CmdOrCtrl+Q"),
        )?)?;
    }
    add_file_items(app, &menu)?;
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        let id = event.id().as_ref();
        if id == QUIT_ITEM && !must_ask_before_leaving(app) {
            app.exit(0);
        } else if FILE_ITEMS.iter().any(|(item, _, _)| *item == id) {
            run_in_page(app, id);
        }
    });
    Ok(())
}

/// The File menu's own items: the page's command (`FILE_COMMAND_IDS` in the page's shellmenu.ts), the item's name and its key.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
const FILE_ITEMS: [(&str, &str, &str); 4] = [
    ("file.new", "New", "CmdOrCtrl+N"),
    ("file.open", "Open\u{2026}", "CmdOrCtrl+O"),
    ("file.save", "Save", "CmdOrCtrl+S"),
    ("file.saveAs", "Save As\u{2026}", "CmdOrCtrl+Shift+S"),
];

/// Put New, Open, Save and Save As at the top of the File menu (Save and Save As after a separator).
#[cfg(target_os = "macos")]
fn add_file_items(
    app: &tauri::AppHandle,
    menu: &tauri::menu::Menu<tauri::Wry>,
) -> tauri::Result<()> {
    use tauri::menu::{MenuItem, MenuItemKind, PredefinedMenuItem};
    for entry in menu.items()? {
        let MenuItemKind::Submenu(file) = entry else {
            continue;
        };
        if file.text()? != "File" {
            continue;
        }
        file.insert(&PredefinedMenuItem::separator(app)?, 0)?;
        for (place, (id, name, key)) in FILE_ITEMS.iter().enumerate().rev() {
            file.insert(&MenuItem::with_id(app, *id, *name, true, Some(*key))?, 0)?;
            if place == 2 {
                file.insert(&PredefinedMenuItem::separator(app)?, 0)?;
            }
        }
    }
    Ok(())
}

/// Run one of the page's file commands, as its key would. The page ignores any other name (shellmenu.ts).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn run_in_page(app: &tauri::AppHandle, command: &str) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.eval(format!(
            "window.__pliableMenu&&window.__pliableMenu({})",
            js_string(command)
        ));
    }
}

/// Stop the core the shell started, if it is still running.
fn stop_core(handle: &tauri::AppHandle) {
    if let Some(mut child) = handle.state::<Core>().0.lock().unwrap().take() {
        let _ = child.kill();
        let _ = child.wait();
    }
}

/// On a termination signal (SIGTERM, SIGINT, SIGHUP) stop the core and exit, since the process would otherwise end
/// without reaching the exit handling in `main`.
#[cfg(unix)]
fn stop_core_on_signal(handle: tauri::AppHandle) -> std::io::Result<()> {
    use signal_hook::consts::{SIGHUP, SIGINT, SIGTERM};
    let mut signals = signal_hook::iterator::Signals::new([SIGTERM, SIGINT, SIGHUP])?;
    std::thread::spawn(move || {
        if let Some(signal) = signals.forever().next() {
            stop_core(&handle);
            std::process::exit(128 + signal);
        }
    });
    Ok(())
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Core(Mutex::new(None)))
        .manage(Leaving::default())
        .manage(CurrentFile::default())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            ask_on_menu_quit(app.handle())?;
            #[cfg(unix)]
            stop_core_on_signal(app.handle().clone())?;
            let dir = program_dir();
            let port = pick_port();
            let mut builder =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title(window_title(None))
                    .inner_size(1440.0, 900.0)
                    .min_inner_size(900.0, 600.0)
                    .on_document_title_changed(|window, title| {
                        window
                            .state::<Leaving>()
                            .unsaved
                            .store(title_says_unsaved(&title), Ordering::SeqCst);
                        let project = title_project(&title);
                        *window.state::<CurrentFile>().titled.lock().unwrap() =
                            project.map(str::to_string);
                        let _ = window.set_title(&window_title(project));
                    });
            #[cfg(not(target_os = "macos"))]
            {
                builder = builder.data_directory(data_root(&dir).join("webview"));
            }
            #[cfg(any(target_os = "linux", target_os = "macos"))]
            {
                builder = builder
                    .on_download(save_download)
                    .initialization_script(SHELL_SAVES_SCRIPT);
            }
            let window = builder.build()?;
            match start_core(&dir, port) {
                Ok(child) => {
                    *app.state::<Core>().0.lock().unwrap() = Some(child);
                    open_when_ready(app.handle().clone(), window, port);
                }
                Err(message) => show_error(&window, &message),
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the Pliable shell");

    app.run(|handle, event| match event {
        // Closing the window or quitting with unsaved work asks first.
        RunEvent::WindowEvent {
            event: WindowEvent::CloseRequested { api, .. },
            ..
        } => {
            if must_ask_before_leaving(handle) {
                api.prevent_close();
            }
        }
        RunEvent::ExitRequested { api, .. } => {
            if must_ask_before_leaving(handle) {
                api.prevent_exit();
            }
        }
        RunEvent::Exit => {
            stop_core(handle);
        }
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An empty folder for one test, in the system's temporary folder.
    fn scratch(name: &str) -> PathBuf {
        let folder =
            std::env::temp_dir().join(format!("pliable-shell-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn the_page_replaces_the_loading_page_in_the_history() {
        assert_eq!(open_page_script(8770), format!("location.replace(\"http://{HOST}:8770/\")"));
    }

    #[test]
    fn a_saved_name_without_the_file_extension_gets_it() {
        let temp = Path::new("tmp").join("bracket.plbl");
        let named = |n: &str| with_download_extension(PathBuf::from(n), &temp);
        assert_eq!(named("bracket"), PathBuf::from("bracket.plbl"));
        assert_eq!(named("bracket.v2"), PathBuf::from("bracket.v2.plbl"));
        assert_eq!(named("bracket.plbl"), PathBuf::from("bracket.plbl"));
        assert_eq!(named("bracket.PLBL"), PathBuf::from("bracket.PLBL"));
        let bare = Path::new("tmp").join("pliable-file");
        assert_eq!(with_download_extension(PathBuf::from("x"), &bare), PathBuf::from("x"));
    }

    #[test]
    fn a_title_names_the_project_file_after_the_unsaved_mark() {
        assert_eq!(title_project("Pliable"), None);
        assert_eq!(title_project("\u{2022} Pliable"), None);
        assert_eq!(
            title_project("bracket.plbl - Pliable"),
            Some("bracket.plbl")
        );
        assert_eq!(
            title_project("\u{2022} a - b.plbl - Pliable"),
            Some("a - b.plbl")
        );
        assert!(window_title(Some("bracket.plbl")).starts_with("bracket.plbl - Pliable "));
        assert!(window_title(None).starts_with("Pliable "));
    }

    #[test]
    fn a_project_is_saved_in_place_only_over_the_file_its_title_names() {
        let folder = scratch("in-place");
        fs::create_dir_all(&folder).unwrap();
        let written = folder.join("bracket.plbl");
        let temp = Path::new("tmp").join("bracket.plbl");
        let place =
            |titled: Option<&str>, written: Option<&Path>| save_in_place(&temp, titled, written);
        assert_eq!(
            place(Some("bracket.plbl"), Some(&written)),
            Some(written.clone())
        );
        assert_eq!(place(None, Some(&written)), None, "Save As, or a new model");
        assert_eq!(
            place(Some("other.plbl"), Some(&written)),
            None,
            "another project was opened"
        );
        assert_eq!(
            place(Some("bracket.plbl"), None),
            None,
            "nothing written yet"
        );
        let export = Path::new("tmp").join("bracket.step");
        assert_eq!(
            save_in_place(&export, Some("bracket.plbl"), Some(&written)),
            None
        );
        let gone = folder.join("removed").join("bracket.plbl");
        assert_eq!(place(Some("bracket.plbl"), Some(&gone)), None);
        let _ = fs::remove_dir_all(&folder);
    }

    #[test]
    fn each_download_gets_a_folder_of_its_own() {
        let root = scratch("own-folder");
        let (first, second) = (new_download_folder(&root), new_download_folder(&root));
        assert_ne!(first, second);
        assert_eq!(first.parent(), Some(root.as_path()));
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_file_left_by_an_earlier_run_is_not_in_the_way() {
        let root = scratch("left-behind");
        fs::write(root.join("bracket.plbl"), b"left behind").unwrap(); // where every download of that name used to go
        let target = new_download_folder(&root).join("bracket.plbl");
        assert!(!target.exists());
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn only_old_leftovers_are_removed() {
        let root = scratch("old-leftovers");
        fs::create_dir_all(root.join("123-1-0")).unwrap();
        fs::write(root.join("123-1-0").join("part.plbl"), b"x").unwrap();
        fs::write(root.join("bracket.plbl"), b"x").unwrap();
        let now = std::time::SystemTime::now();
        remove_old_downloads(&root, now, OLD_DOWNLOAD);
        assert!(
            root.join("123-1-0").join("part.plbl").exists() && root.join("bracket.plbl").exists()
        );
        remove_old_downloads(&root, now + OLD_DOWNLOAD * 2, OLD_DOWNLOAD);
        assert_eq!(fs::read_dir(&root).unwrap().count(), 0);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_missing_downloads_folder_is_no_error() {
        remove_old_downloads(
            &std::env::temp_dir().join("pliable-shell-test-not-there"),
            std::time::SystemTime::now(),
            OLD_DOWNLOAD,
        );
    }

    #[test]
    fn app_bundle_is_recognized_only_on_macos() {
        let dir = Path::new("/Applications/Pliable.app/Contents/MacOS");
        assert_eq!(in_app_bundle(dir), cfg!(target_os = "macos"));
        let core = if cfg!(target_os = "macos") {
            "/Applications/Pliable.app/Contents/Resources/core"
        } else {
            "/Applications/Pliable.app/Contents/MacOS/core"
        };
        assert_eq!(core_program(dir).parent(), Some(Path::new(core)));
    }

    #[test]
    fn other_folders_are_not_app_bundles() {
        for dir in [
            "/opt/pliable",
            "/Applications/Pliable/Contents/MacOS",
            "/x/Pliable.app/Contents/Resources",
            "/x/Pliable.app/MacOS",
        ] {
            assert!(!in_app_bundle(Path::new(dir)), "{dir}");
        }
    }

    #[test]
    fn the_title_mark_means_unsaved_work() {
        assert!(title_says_unsaved("\u{2022} Pliable"));
        assert!(!title_says_unsaved("Pliable"));
        assert!(!title_says_unsaved("Pliable \u{2022} "));
        assert!(!title_says_unsaved(""));
    }
}

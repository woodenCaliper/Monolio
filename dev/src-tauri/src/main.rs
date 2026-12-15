// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use tauri_plugin_dialog::DialogExt;

/// `write_document` overwrites a file silently (no dialog), so it must only ever touch a file the user already chose through a native dialog in this session.
/// Without this gate, any script running in the WebView could call `write_document` with an arbitrary path and write anywhere the process can reach (e.g. the Windows Startup folder). `withGlobalTauri` is on, so a single sanitizer bypass in a hostile document (past the CSP in tauri.conf.json) would otherwise reach the whole machine. This caps the blast radius to the one file the user is already working on.
#[derive(Default)]
struct AllowedPaths(Mutex<HashSet<PathBuf>>);

/// Canonicalizing collapses `.`/`..` and symlinks so the same file is recognized however it is spelled; if that fails (e.g. the file was removed) the path is used as written, which can only ever be stricter, never looser.
fn path_key(path: &Path) -> PathBuf {
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

fn remember_path(allowed: &AllowedPaths, path: &Path) {
    if let Ok(mut set) = allowed.0.lock() {
        set.insert(path_key(path));
    }
}

/// The recently used documents for the File menu (Issue #380), newest first. The list is kept here and not in the page, and
/// `open_recent_document` only reads a path that is in it, so a script in the page cannot name an arbitrary file to read: only
/// documents the user opened or saved through a dialog, a drop, a link or the command line ever get in.
/// It is written to the app's config folder so it survives a restart; a list that cannot be read or written only means an empty menu.
#[derive(Default)]
struct RecentDocuments {
    file: Mutex<Option<PathBuf>>,
    list: Mutex<Vec<PathBuf>>,
}

const RECENT_LIMIT: usize = 10;

fn load_recent(recent: &RecentDocuments, file: PathBuf) {
    let saved: Vec<String> = std::fs::read_to_string(&file)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    if let Ok(mut list) = recent.list.lock() {
        *list = saved.into_iter().map(PathBuf::from).take(RECENT_LIMIT).collect();
    }
    if let Ok(mut slot) = recent.file.lock() {
        *slot = Some(file);
    }
}

fn save_recent(recent: &RecentDocuments, list: &[PathBuf]) {
    let Some(file) = recent.file.lock().ok().and_then(|slot| slot.clone()) else {
        return;
    };
    let paths: Vec<String> = list.iter().map(|path| path.to_string_lossy().to_string()).collect();
    if let Ok(text) = serde_json::to_string(&paths) {
        if let Some(folder) = file.parent() {
            let _ = std::fs::create_dir_all(folder);
        }
        let _ = write_file_atomically(&file, text.as_bytes());
    }
}

fn note_recent(recent: &RecentDocuments, path: &Path) {
    let key = path_key(path);
    let Ok(mut list) = recent.list.lock() else {
        return;
    };
    list.retain(|item| path_key(item) != key);
    list.insert(0, key);
    list.truncate(RECENT_LIMIT);
    save_recent(recent, &list);
}

/// Every way a document comes in or goes out through a dialog, a drop, a link or the command line ends here, so the save gate and the File menu's list stay the same set.
fn remember_document(allowed: &AllowedPaths, recent: &RecentDocuments, path: &Path) {
    remember_path(allowed, path);
    note_recent(recent, path);
}

fn is_allowed_path(allowed: &AllowedPaths, path: &Path) -> bool {
    allowed
        .0
        .lock()
        .map(|set| set.contains(&path_key(path)))
        .unwrap_or(false)
}

/// `std::fs::canonicalize` on Windows returns the verbatim form: `\?\C:\dir\a.html`, or `\?\UNC\server\share\a.html` for a network share. Only stripping `\?\` turned the share into `UNC\server\share\a.html`, a relative path, so Ctrl+S was refused and the outside-change watch stopped (v346).
/// The share goes back to `\server\share\a.html`; a drive path loses the prefix; anything else is kept.
fn display_path(path: &Path) -> String {
    let text = path.to_string_lossy();
    if let Some(share) = text.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{share}");
    }
    text.strip_prefix(r"\\?\").unwrap_or(&text).to_string()
}

/// `std::fs::write` truncates the file first, so a crash or power loss mid-write left an empty or cut-off file, and a Monolio document is the whole document in one file (v275, Issue #200). So the bytes go to a temporary file in the same folder (same volume, so the rename is a replace, not a copy), are flushed to disk, and then the temporary file replaces the target. On any failure the temporary file is removed and the target is left untouched.
/// A symbolic link is followed (the link's target is written, the link stays a link; before, the rename put a plain file in place of the link and the real file kept the old contents), and on Unix the file keeps its permissions (the temporary file was created with the default ones, so a 0600 document became readable by others) (v346). A hard link to the file still ends up pointing at the old contents: that is the price of never leaving a half-written file.
fn write_file_atomically(path: &Path, contents: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let followed = std::fs::symlink_metadata(path)
        .ok()
        .filter(|meta| meta.file_type().is_symlink())
        .and_then(|_| std::fs::canonicalize(path).ok());
    let path = followed.as_deref().unwrap_or(path);
    let permissions = std::fs::metadata(path).ok().map(|meta| meta.permissions());
    let folder = path.parent().filter(|folder| !folder.as_os_str().is_empty()).unwrap_or_else(|| Path::new("."));
    let name = path
        .file_name()
        .ok_or_else(|| "保存先のファイル名が分かりません".to_string())?
        .to_string_lossy();
    let temp = folder.join(format!(".{name}.{}.monolio-saving", std::process::id()));
    let written = (|| -> std::io::Result<()> {
        let mut file = std::fs::File::create(&temp)?;
        keep_permissions(&file, permissions.as_ref())?;
        file.write_all(contents)?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&temp, path)
    })();
    if let Err(error) = written {
        let _ = std::fs::remove_file(&temp);
        return Err(error.to_string());
    }
    Ok(())
}

/// Only on Unix: on Windows the only permission is the read-only flag, and a read-only file cannot be replaced anyway (v346).
#[cfg(unix)]
fn keep_permissions(file: &std::fs::File, permissions: Option<&std::fs::Permissions>) -> std::io::Result<()> {
    match permissions {
        Some(permissions) => file.set_permissions(permissions.clone()),
        None => Ok(()),
    }
}

#[cfg(not(unix))]
fn keep_permissions(_file: &std::fs::File, _permissions: Option<&std::fs::Permissions>) -> std::io::Result<()> {
    Ok(())
}

/// The editor checks for outside edits every few seconds; with a fingerprint it reads the whole file only when it changed, instead of reading and hashing a possibly tens-of-megabytes file every time (v275, Issue #199).
fn is_html_path(path: &Path) -> bool {
    path.extension()
        .map(|ext| ext.eq_ignore_ascii_case("html") || ext.eq_ignore_ascii_case("htm"))
        .unwrap_or(false)
}

fn file_stamp(path: &Path) -> Result<String, String> {
    let metadata = std::fs::metadata(path).map_err(|error| error.to_string())?;
    let modified = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    Ok(format!("{modified}:{}", metadata.len()))
}

#[tauri::command]
fn document_stamp(allowed: tauri::State<'_, AllowedPaths>, path: String) -> Result<String, String> {
    let path = Path::new(&path);
    if !is_allowed_path(&allowed, path) {
        return Err("このファイルは見られません(このセッションで開いたか保存したファイルだけ)".to_string());
    }
    file_stamp(path)
}

// The commands that show a native dialog are async (v281): a plain #[tauri::command] fn runs on the main thread, and the
// dialog plugin's blocking_* calls hand the dialog to the main thread and wait for it, so on Linux (GTK) the app froze as soon
// as Open, Save As, saving an attachment or the discard confirmation was used. An async command waits on a worker thread.
#[tauri::command]
async fn save_document_as(
    app: tauri::AppHandle,
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    suggested_name: String,
    contents: String,
) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_file_name(suggested_name)
        .add_filter("Single HTML document", &["html"])
        .blocking_save_file();

    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    write_file_atomically(&path, contents.as_bytes())?;
    remember_document(&allowed, &recent, &path);
    Ok(Some(path.to_string_lossy().to_string()))
}

/// The WebView's own download (an `<a download>` click) saves silently into the Downloads folder with no visible sign in this window, so users thought downloads did not work (v189).
/// The bytes arrive as the raw request body (no JSON array of numbers, which is slow for large files); the file name arrives percent-encoded in the `x-file-name` header (headers are ASCII only).
#[tauri::command]
async fn save_attachment(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<Option<String>, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("save_attachment expects the file bytes as the request body".to_string());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|value| value.to_str().ok())
        .map(percent_decode)
        .unwrap_or_default();
    let mut dialog = app.dialog().file();
    if !name.is_empty() {
        dialog = dialog.set_file_name(name);
    }
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    write_file_atomically(&path, bytes)?;
    Ok(Some(path.to_string_lossy().to_string()))
}

fn percent_decode(text: &str) -> String {
    let source = text.as_bytes();
    let mut bytes = Vec::with_capacity(source.len());
    let mut index = 0;
    while index < source.len() {
        if source[index] == b'%' && index + 2 < source.len() {
            let hex = std::str::from_utf8(&source[index + 1..index + 3]).ok();
            if let Some(value) = hex.and_then(|hex| u8::from_str_radix(hex, 16).ok()) {
                bytes.push(value);
                index += 3;
                continue;
            }
        }
        bytes.push(source[index]);
        index += 1;
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

/// Only http, https and mailto are accepted, matching the editor's own check (v200).
/// The URL goes to the OS's own call (ShellExecuteW), never to explorer.exe on a command line (v270, Issue #67): explorer.exe reads its command line as comma-separated switches, so a link like `http://x/?q=1,C:\path\file.cmd` (or `…,/root,…`) made it run the local file, and any URL with a comma opened the wrong thing (reproduced on Windows 11).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    let allowed = lower.starts_with("http://") || lower.starts_with("https://") || lower.starts_with("mailto:");
    if !allowed || url.chars().any(|c| c.is_whitespace() || c == '"' || c == '<' || c == '>') {
        return Err("このリンクは開けません(http・https・mailto だけ)".to_string());
    }
    shell_open_url(&url)
}

#[cfg(windows)]
fn shell_open_url(url: &str) -> Result<(), String> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let wide = |text: &str| text.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let verb = wide("open");
    let file = wide(url);
    // SAFETY: both strings are NUL-terminated UTF-16 buffers that outlive the call; the other pointers are null.
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), verb.as_ptr(), file.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
    };
    if result as isize > 32 {
        Ok(())
    } else {
        Err(format!("リンクを開けませんでした(コード {})", result as isize))
    }
}

/// Linux (v278): GIO gets the whole URL as one value and hands it to the default browser, so it is never split on commas or spaces.
#[cfg(target_os = "linux")]
fn shell_open_url(url: &str) -> Result<(), String> {
    gio::AppInfo::launch_default_for_uri(url, None::<&gio::AppLaunchContext>)
        .map_err(|error| format!("リンクを開けませんでした({error})"))
}

#[cfg(not(any(windows, target_os = "linux")))]
fn shell_open_url(_url: &str) -> Result<(), String> {
    Err("この環境ではリンクを開けません".to_string())
}

/// Refuses any path the user did not open or save here (see `AllowedPaths`): without a dialog there is no user intent for an arbitrary destination, so a script-supplied path is rejected rather than written.
#[tauri::command]
fn write_document(
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    path: String,
    contents: String,
) -> Result<String, String> {
    let path = Path::new(&path);
    if !is_allowed_path(&allowed, path) {
        return Err("このファイルには保存できません(このセッションで開いたか保存したファイルだけ上書きできます)".to_string());
    }
    write_file_atomically(path, contents.as_bytes())?;
    note_recent(&recent, path);
    file_stamp(path)
}

#[tauri::command]
async fn read_document(
    app: tauri::AppHandle,
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
) -> Result<Option<OpenedDocument>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("Single HTML document", &["html"])
        .blocking_pick_file();

    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|error| error.to_string())?;
    let contents = std::fs::read_to_string(&path).map_err(|error| error.to_string())?;
    let stamp = file_stamp(&path).ok();
    remember_document(&allowed, &recent, &path);
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default();
    Ok(Some(OpenedDocument {
        path: path.to_string_lossy().to_string(),
        name,
        contents,
        stamp,
    }))
}

/// `base` must be a file the user opened or saved in this session (`AllowedPaths`), so a script cannot pick an arbitrary starting folder. Only relative paths to .html / .htm files are accepted (no drive letters, schemes or absolute paths) (v236).
#[tauri::command]
fn read_linked_document(
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    base: String,
    href: String,
) -> Result<OpenedDocument, String> {
    let base_path = Path::new(&base);
    if !is_allowed_path(&allowed, base_path) {
        return Err("今の文書の場所が分かりません(このセッションで開いたか保存した文書から開けます)".to_string());
    }
    let without_fragment = href.split(['#', '?']).next().unwrap_or("");
    let relative = percent_decode(without_fragment);
    let looks_absolute = relative.contains(':') || relative.starts_with('/') || relative.starts_with('\\');
    if relative.trim().is_empty() || looks_absolute {
        return Err(format!("この行き先は開けません(同じ場所からの相対パスだけ): {relative}"));
    }
    let folder = base_path.parent().ok_or_else(|| "今の文書のフォルダが分かりません".to_string())?;
    let target = std::fs::canonicalize(folder.join(&relative)).map_err(|_| format!("見つかりません: {relative}"))?;
    if !is_html_path(&target) {
        return Err(format!("HTML の文書だけ開けます: {relative}"));
    }
    let contents = std::fs::read_to_string(&target).map_err(|error| error.to_string())?;
    let stamp = file_stamp(&target).ok();
    remember_document(&allowed, &recent, &target);
    let name = target
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default();
    let shown = display_path(&target);
    Ok(OpenedDocument { path: shown, name, contents, stamp })
}

#[tauri::command]
async fn confirm_discard(app: tauri::AppHandle, message: String) -> bool {
    app.dialog()
        .message(message)
        .title("Monolio")
        .buttons(tauri_plugin_dialog::MessageDialogButtons::OkCancel)
        .blocking_show()
}

#[derive(serde::Serialize)]
struct OpenedDocument {
    path: String,
    name: String,
    contents: String,
    stamp: Option<String>,
}

#[derive(serde::Serialize)]
struct RecentDocument {
    path: String,
    name: String,
    exists: bool,
}

fn file_name_of(path: &Path) -> String {
    path.file_name().map(|value| value.to_string_lossy().to_string()).unwrap_or_default()
}

#[tauri::command]
fn recent_documents(recent: tauri::State<'_, RecentDocuments>) -> Vec<RecentDocument> {
    let list = recent.list.lock().map(|list| list.clone()).unwrap_or_default();
    list.iter()
        .map(|path| RecentDocument { path: display_path(path), name: file_name_of(path), exists: path.is_file() })
        .collect()
}

/// Reads only a path that is in the recent list (see `RecentDocuments`). A file that is gone is dropped from the list, so the menu does not keep offering it.
#[tauri::command]
fn open_recent_document(
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    path: String,
) -> Result<OpenedDocument, String> {
    let found = recent
        .list
        .lock()
        .map_err(|error| error.to_string())?
        .iter()
        .find(|item| display_path(item) == path)
        .cloned()
        .ok_or_else(|| "最近使ったファイルの一覧にありません".to_string())?;
    if !found.is_file() {
        if let Ok(mut list) = recent.list.lock() {
            list.retain(|item| item != &found);
            save_recent(&recent, &list);
        }
        return Err(format!("見つかりません(移動したか消された可能性があります): {}", display_path(&found)));
    }
    let contents = std::fs::read_to_string(&found).map_err(|error| error.to_string())?;
    let stamp = file_stamp(&found).ok();
    remember_document(&allowed, &recent, &found);
    Ok(OpenedDocument { path: display_path(&found), name: file_name_of(&found), contents, stamp })
}

#[tauri::command]
fn clear_recent_documents(recent: tauri::State<'_, RecentDocuments>) {
    if let Ok(mut list) = recent.list.lock() {
        list.clear();
        save_recent(&recent, &list);
    }
}

/// The document handed to the app from outside (Issue #329). Kept here until the editor takes it, so a request that arrives before the page has loaded is not lost.
#[derive(Default)]
struct RequestedDocument(Mutex<Option<PathBuf>>);

/// Closing a Tauri window does not run the page's `beforeunload` prompt, so without this the window closed without asking and the last edits were lost (v346).
/// Kept per window (Issue #356): with one flag for the whole app, saving in one window made a window that still had changes close without asking.
#[derive(Default)]
struct UnsavedChanges {
    unsaved: Mutex<HashSet<String>>,
    asking: Mutex<HashSet<String>>,
}

/// Inserts or removes `label`; returns whether it was there before.
fn toggle_label(set: &Mutex<HashSet<String>>, label: &str, present: bool) -> bool {
    let Ok(mut set) = set.lock() else {
        return false;
    };
    let was = set.contains(label);
    if present {
        set.insert(label.to_string());
    } else {
        set.remove(label);
    }
    was
}

fn has_label(set: &Mutex<HashSet<String>>, label: &str) -> bool {
    set.lock().map(|set| set.contains(label)).unwrap_or(false)
}

#[tauri::command]
fn set_unsaved(window: tauri::Window, state: tauri::State<'_, UnsavedChanges>, unsaved: bool) {
    toggle_label(&state.unsaved, window.label(), unsaved);
}

/// Done here, not in the page, so a page that has stopped responding can still be closed (the question still comes up) (v346).
fn confirm_close(window: &tauri::Window, api: &tauri::CloseRequestApi) {
    use tauri::{Emitter, Manager};
    let label = window.label().to_string();
    let state = window.state::<UnsavedChanges>();
    if !has_label(&state.unsaved, &label) {
        return;
    }
    api.prevent_close();
    if toggle_label(&state.asking, &label, true) {
        return;
    }
    // To this window only: a plain emit reaches every window, and each would write its drafts for nothing.
    let _ = window.emit_to(label.as_str(), "monolio-close-request", ());
    let target = window.clone();
    window
        .dialog()
        .message("保存していない変更があります。保存せずに閉じますか?(「OK」で閉じます)")
        .title("Monolio")
        .buttons(tauri_plugin_dialog::MessageDialogButtons::OkCancel)
        .show(move |close| {
            toggle_label(&target.state::<UnsavedChanges>().asking, target.label(), false);
            if close {
                let _ = target.destroy();
            }
        });
}

/// The window the user used last. A document handed to the running app opens there (Issue #356).
struct LastFocused(Mutex<String>);

impl Default for LastFocused {
    fn default() -> Self {
        LastFocused(Mutex::new("main".to_string()))
    }
}

fn request_window(app: &tauri::AppHandle) -> Option<tauri::WebviewWindow> {
    use tauri::Manager;
    let last = app.state::<LastFocused>().0.lock().ok().map(|label| label.clone());
    last.and_then(|label| app.get_webview_window(&label))
        .or_else(|| app.get_webview_window("main"))
        .or_else(|| app.webview_windows().into_values().next())
}

/// The id only names a transfer the page waits for; anything else is refused so it cannot break out of the script below.
fn is_transfer_id(transfer: &str) -> bool {
    !transfer.is_empty() && transfer.len() <= 64 && transfer.chars().all(|c| c.is_ascii_alphanumeric())
}

static NEXT_WINDOW: AtomicUsize = AtomicUsize::new(1);

/// A tab dragged out of a window opens in a new window (Issue #356). The new window asks the old one for the tab by this id.
/// Async: building a window from a synchronous command deadlocks on Windows.
#[tauri::command]
async fn open_tab_window(app: tauri::AppHandle, transfer: String, x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    if !is_transfer_id(&transfer) {
        return Err("渡すタブの印が正しくありません".to_string());
    }
    let label = format!("tab-window-{}", NEXT_WINDOW.fetch_add(1, Ordering::SeqCst));
    tauri::WebviewWindowBuilder::new(&app, label, tauri::WebviewUrl::App("tabs.html".into()))
        .title("Monolio")
        .initialization_script(format!("window.__MONOLIO_TRANSFER__ = \"{transfer}\";"))
        .inner_size(width.clamp(640.0, 10000.0), height.clamp(480.0, 10000.0))
        .min_inner_size(640.0, 480.0)
        .position(x, y)
        .build()
        .map_err(|error| error.to_string())?;
    Ok(())
}

const OPEN_SCHEME: &str = "monolio";

/// A link or argument can be made by anyone (a web page can send the browser to `monolio://…`), so only a single argument naming an existing `.html` / `.htm` file is accepted. Opening only reads the file; its contents go through the same sanitizer as any opened document.
fn requested_path_from_args<S: AsRef<str>>(args: &[S]) -> Option<PathBuf> {
    let [_, arg] = args else {
        return None;
    };
    let arg = arg.as_ref().trim();
    let is_link = arg
        .get(..OPEN_SCHEME.len() + 1)
        .is_some_and(|head| head.eq_ignore_ascii_case(&format!("{OPEN_SCHEME}:")));
    let path = if is_link {
        let link = url::Url::parse(arg).ok()?;
        if link.host_str() != Some("open") {
            return None;
        }
        let file = link.query_pairs().find(|(key, _)| key == "file")?.1.into_owned();
        let file = url::Url::parse(&file).ok()?;
        if file.scheme() != "file" {
            return None;
        }
        file.to_file_path().ok()?
    } else if arg.contains("://") {
        return None;
    } else {
        PathBuf::from(arg)
    };
    if !is_html_path(&path) || !path.is_file() {
        return None;
    }
    Some(std::fs::canonicalize(&path).unwrap_or(path))
}

#[tauri::command]
fn take_requested_document(
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    requested: tauri::State<'_, RequestedDocument>,
    open: bool,
) -> Result<Option<OpenedDocument>, String> {
    let taken = requested.0.lock().map_err(|error| error.to_string())?.take();
    let Some(path) = taken.filter(|_| open) else {
        return Ok(None);
    };
    let contents = std::fs::read_to_string(&path).map_err(|error| error.to_string())?;
    let stamp = file_stamp(&path).ok();
    remember_document(&allowed, &recent, &path);
    let name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_default();
    let shown = display_path(&path);
    Ok(Some(OpenedDocument { path: shown, name, contents, stamp }))
}

/// The fonts installed on this PC (Issue #400). The page picks a font by family name and, when saving, cuts the characters it uses
/// out of the font file. The page names a face only by the id this list gave it, so a script cannot read an arbitrary file.
/// Scanning the system fonts takes a moment, so it happens on first use and is kept.
#[derive(Default)]
struct SystemFonts(Mutex<Option<fontdb::Database>>);

fn with_system_fonts<T>(fonts: &SystemFonts, read: impl FnOnce(&fontdb::Database) -> T) -> Result<T, String> {
    let mut slot = fonts.0.lock().map_err(|error| error.to_string())?;
    let database = slot.get_or_insert_with(|| {
        let mut database = fontdb::Database::new();
        database.load_system_fonts();
        database
    });
    Ok(read(database))
}

#[tauri::command]
async fn system_font_families(fonts: tauri::State<'_, SystemFonts>) -> Result<Vec<String>, String> {
    with_system_fonts(&fonts, |database| {
        let mut names: Vec<String> = database.faces().filter_map(|face| face.families.first().map(|(name, _)| name.clone())).collect();
        names.sort_by_key(|name| name.to_lowercase());
        names.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
        names
    })
}

#[derive(serde::Serialize)]
struct SystemFontFace {
    id: String,
    index: u32,
    weight: u16,
    italic: bool,
    size: u64,
}

/// The face the browser would draw for this family, weight and style (the closest one, as CSS does).
#[tauri::command]
async fn system_font_face(fonts: tauri::State<'_, SystemFonts>, family: String, weight: u16, italic: bool) -> Result<Option<SystemFontFace>, String> {
    with_system_fonts(&fonts, |database| {
        let style = if italic { fontdb::Style::Italic } else { fontdb::Style::Normal };
        let query = fontdb::Query { families: &[fontdb::Family::Name(&family)], weight: fontdb::Weight(weight), stretch: fontdb::Stretch::Normal, style };
        let id = database.query(&query)?;
        let face = database.face(id)?;
        let size = match &face.source {
            fontdb::Source::File(path) | fontdb::Source::SharedFile(path, _) => std::fs::metadata(path).map(|meta| meta.len()).unwrap_or(0),
            fontdb::Source::Binary(data) => data.as_ref().as_ref().len() as u64,
        };
        Some(SystemFontFace { id: format!("{id:?}"), index: face.index, weight: face.weight.0, italic: face.style != fontdb::Style::Normal, size })
    })
}

/// Raw bytes, not JSON: a font file is megabytes.
#[tauri::command]
async fn read_system_font(fonts: tauri::State<'_, SystemFonts>, id: String) -> Result<tauri::ipc::Response, String> {
    let bytes = with_system_fonts(&fonts, |database| {
        let face = database.faces().find(|face| format!("{:?}", face.id) == id)?;
        match &face.source {
            fontdb::Source::File(path) | fontdb::Source::SharedFile(path, _) => std::fs::read(path).ok(),
            fontdb::Source::Binary(data) => Some(data.as_ref().as_ref().to_vec()),
        }
    })?;
    bytes.map(tauri::ipc::Response::new).ok_or_else(|| "この書体のファイルを読めません".to_string())
}

/// The files of the last drop on the window (Issue #347). Only the OS drop event fills it, so a script in the page cannot name an arbitrary file to read.
#[derive(Default)]
struct DroppedFiles(Mutex<Vec<PathBuf>>);

fn dropped_path(dropped: &DroppedFiles, path: &str) -> Result<PathBuf, String> {
    let wanted = path_key(Path::new(path));
    dropped
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .iter()
        .find(|candidate| path_key(candidate) == wanted)
        .cloned()
        .ok_or_else(|| "窓に落とされたファイルではありません".to_string())
}

#[derive(serde::Serialize)]
struct DroppedDocument {
    path: String,
    stamp: Option<String>,
}

/// Called only once the page has found a Monolio document in the dropped file, so an ordinary HTML that is merely attached never becomes a file `write_document` may overwrite.
#[tauri::command]
fn open_dropped_document(
    allowed: tauri::State<'_, AllowedPaths>,
    recent: tauri::State<'_, RecentDocuments>,
    dropped: tauri::State<'_, DroppedFiles>,
    path: String,
) -> Result<DroppedDocument, String> {
    let path = dropped_path(&dropped, &path)?;
    if !is_html_path(&path) {
        return Err("HTML の文書だけ開けます".to_string());
    }
    remember_document(&allowed, &recent, &path);
    let stamp = file_stamp(&path).ok();
    Ok(DroppedDocument { path: display_path(&std::fs::canonicalize(&path).unwrap_or(path)), stamp })
}

/// Raw bytes, not JSON: a JSON array of numbers is several times the size of the file.
#[tauri::command]
fn read_dropped_file(dropped: tauri::State<'_, DroppedFiles>, path: String) -> Result<tauri::ipc::Response, String> {
    let path = dropped_path(&dropped, &path)?;
    let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

fn main() {
    let launch_request = requested_path_from_args(&std::env::args().collect::<Vec<_>>());
    tauri::Builder::default()
        // Must come first: a second launch (a click on the saved HTML's button while the app is open) hands its
        // command line to this running app and exits, instead of opening a second window.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            use tauri::{Emitter, Manager};
            let mut requested = false;
            if let Some(path) = requested_path_from_args(&args) {
                if let Ok(mut slot) = app.state::<RequestedDocument>().0.lock() {
                    *slot = Some(path);
                    requested = true;
                }
            }
            let window = request_window(app);
            if let Some(window) = window {
                if requested {
                    let _ = app.emit_to(window.label(), "monolio-open-request", ());
                }
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(AllowedPaths::default())
        .manage(RecentDocuments::default())
        .manage(SystemFonts::default())
        .manage(RequestedDocument(Mutex::new(launch_request)))
        .manage(UnsavedChanges::default())
        .manage(DroppedFiles::default())
        .manage(LastFocused::default())
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => confirm_close(window, api),
            tauri::WindowEvent::Focused(true) => {
                use tauri::Manager;
                if let Ok(mut last) = window.state::<LastFocused>().0.lock() {
                    *last = window.label().to_string();
                }
            }
            tauri::WindowEvent::Destroyed => {
                use tauri::Manager;
                let state = window.state::<UnsavedChanges>();
                toggle_label(&state.unsaved, window.label(), false);
                toggle_label(&state.asking, window.label(), false);
            }
            // Tauri takes the OS drop itself, so on Windows the page gets no HTML drop event with the files; the page hears
            // "tauri://drag-drop" with the paths instead and reads them back through the commands above.
            tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) => {
                use tauri::Manager;
                if let Ok(mut slot) = window.state::<DroppedFiles>().0.lock() {
                    *slot = paths.clone();
                }
            }
            _ => {}
        })
        .setup(|_app| {
            {
                use tauri::Manager;
                if let Ok(folder) = _app.path().app_config_dir() {
                    load_recent(&_app.state::<RecentDocuments>(), folder.join("recent-documents.json"));
                }
            }
            // Point monolio:// at this exe (HKCU on Windows, a .desktop file on Linux), so the link also works for a
            // copy that was not installed (the installer registers it too). A failure only means the button won't work.
            #[cfg(any(windows, target_os = "linux"))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = _app.deep_link().register_all();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![save_document_as, save_attachment, open_url, write_document, document_stamp, read_document, read_linked_document, confirm_discard, take_requested_document, set_unsaved, open_dropped_document, read_dropped_file, open_tab_window, recent_documents, open_recent_document, clear_recent_documents, system_font_families, system_font_face, read_system_font])
        .run(tauri::generate_context!())
        .expect("failed to run the Monolio window");
}

// A network share must stay an absolute \server\share path (v346).
#[cfg(test)]
mod display_path_tests {
    use super::display_path;
    use std::path::Path;

    #[test]
    fn keeps_network_shares_absolute() {
        assert_eq!(display_path(Path::new(r"\\?\UNC\server\share\dir\a.html")), r"\\server\share\dir\a.html");
        assert_eq!(display_path(Path::new(r"\\?\C:\dir\a.html")), r"C:\dir\a.html");
        assert_eq!(display_path(Path::new("/home/me/a.html")), "/home/me/a.html");
    }
}

// Issue #329. `cargo test`.
#[cfg(test)]
mod open_request_tests {
    use super::requested_path_from_args;

    #[test]
    fn accepts_only_an_existing_html_file() {
        let dir = std::env::temp_dir().join(format!("monolio-open-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let doc = dir.join("技術 文書.html");
        std::fs::write(&doc, "<html></html>").unwrap();
        let other = dir.join("notes.txt");
        std::fs::write(&other, "x").unwrap();
        let link = |path: &std::path::Path| {
            let file = url::Url::from_file_path(path).unwrap();
            let mut link = url::Url::parse("monolio://open").unwrap();
            link.query_pairs_mut().append_pair("file", file.as_str());
            link.to_string()
        };
        let canonical = std::fs::canonicalize(&doc).unwrap();
        let exe = "Monolio.exe".to_string();

        assert_eq!(requested_path_from_args(&[exe.clone(), link(&doc)]), Some(canonical.clone()));
        assert_eq!(requested_path_from_args(&[exe.clone(), doc.to_string_lossy().to_string()]), Some(canonical));
        assert_eq!(requested_path_from_args(&[exe.clone(), link(&other)]), None);
        assert_eq!(requested_path_from_args(&[exe.clone(), link(&dir.join("missing.html"))]), None);
        assert_eq!(requested_path_from_args(&[exe.clone(), dir.to_string_lossy().to_string()]), None);
        let web = format!("monolio://open?file={}", "https%3A%2F%2Fexample.com%2Fa.html");
        assert_eq!(requested_path_from_args(&[exe.clone(), web]), None);
        assert_eq!(requested_path_from_args(&[exe.clone(), link(&doc).replacen("//open", "//run", 1)]), None);
        assert_eq!(requested_path_from_args(&[exe.clone(), link(&doc), "--extra".to_string()]), None);
        assert_eq!(requested_path_from_args(&[exe.clone(), "https://example.com/a.html".to_string()]), None);
        assert_eq!(requested_path_from_args(&[exe]), None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}

// Issue #200 / #199. `cargo test` (runs by default).
#[cfg(test)]
mod save_tests {
    use super::{file_stamp, write_file_atomically};

    fn scratch(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("monolio-save-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn replaces_the_file_and_leaves_no_temporary_file() {
        let dir = scratch("replace");
        let target = dir.join("文書.html");
        std::fs::write(&target, "old contents that are longer than the new ones").unwrap();
        write_file_atomically(&target, "new".as_bytes()).unwrap();
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "new");
        let names: Vec<String> = std::fs::read_dir(&dir).unwrap().map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned()).collect();
        assert_eq!(names, vec!["文書.html".to_string()], "a temporary file was left behind: {names:?}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn follows_a_symbolic_link_and_keeps_the_permissions() {
        use std::os::unix::fs::PermissionsExt;
        let dir = scratch("link");
        let real = dir.join("real.html");
        let link = dir.join("link.html");
        std::fs::write(&real, "old").unwrap();
        std::fs::set_permissions(&real, std::fs::Permissions::from_mode(0o600)).unwrap();
        std::os::unix::fs::symlink(&real, &link).unwrap();
        write_file_atomically(&link, "new".as_bytes()).unwrap();
        assert!(std::fs::symlink_metadata(&link).unwrap().file_type().is_symlink(), "the link was replaced by a plain file");
        assert_eq!(std::fs::read_to_string(&real).unwrap(), "new");
        assert_eq!(std::fs::metadata(&real).unwrap().permissions().mode() & 0o777, 0o600);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn keeps_the_old_contents_when_the_write_fails() {
        let dir = scratch("fail");
        // The target is a folder, so replacing it fails after the temporary file was written.
        let target = dir.join("folder.html");
        std::fs::create_dir_all(target.join("inside")).unwrap();
        assert!(write_file_atomically(&target, "new".as_bytes()).is_err());
        assert!(target.join("inside").is_dir(), "the target was touched");
        let leftovers = std::fs::read_dir(&dir).unwrap().filter(|entry| entry.as_ref().unwrap().file_name() != "folder.html").count();
        assert_eq!(leftovers, 0, "a temporary file was left behind");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_stamp_changes_when_the_file_changes() {
        let dir = scratch("stamp");
        let target = dir.join("a.html");
        write_file_atomically(&target, "one".as_bytes()).unwrap();
        let first = file_stamp(&target).unwrap();
        assert_eq!(first, file_stamp(&target).unwrap());
        std::thread::sleep(std::time::Duration::from_millis(20));
        write_file_atomically(&target, "one more".as_bytes()).unwrap();
        assert_ne!(first, file_stamp(&target).unwrap());
        let _ = std::fs::remove_dir_all(&dir);
    }
}

// Issue #67. It opens the default browser, so it only runs when asked: `cargo test -- --ignored` (Windows).
#[cfg(all(test, windows))]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::mpsc;
    use std::time::Duration;

    #[test]
    #[ignore]
    fn open_url_keeps_commas_and_runs_no_local_file() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let (sender, paths) = mpsc::channel::<String>();
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let mut stream = stream;
                let mut buffer = [0u8; 4096];
                let length = stream.read(&mut buffer).unwrap_or(0);
                let request = String::from_utf8_lossy(&buffer[..length]).to_string();
                let path = request.split_whitespace().nth(1).unwrap_or("").to_string();
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\nMonolio #67 test. You can close this tab.");
                let _ = sender.send(path);
            }
        });
        let dir = std::env::temp_dir().join(format!("monolio-67-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let marker = dir.join("ran.txt");
        let payload = dir.join("payload.cmd");
        std::fs::write(&payload, format!("@echo ran> \"{}\"\r\n@exit\r\n", marker.display())).unwrap();
        let payload = payload.display().to_string();
        for (name, url) in [
            ("query", format!("http://127.0.0.1:{port}/query?q=1,{payload}")),
            ("root", format!("http://127.0.0.1:{port}/root,/root,{payload}")),
        ] {
            super::open_url(url).unwrap();
            let mut got = None;
            while let Ok(path) = paths.recv_timeout(Duration::from_secs(10)) {
                if path.starts_with(&format!("/{name}")) {
                    got = Some(path);
                    break;
                }
            }
            let got = got.unwrap_or_else(|| panic!("{name}: the browser got nothing"));
            assert!(got.contains(','), "{name}: the comma was cut off: {got}");
        }
        std::thread::sleep(Duration::from_secs(3));
        assert!(!marker.exists(), "a crafted link ran a local file");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

// Linux (v278): the same check as the Windows test above, without a real browser. A stand-in browser
// (a .desktop entry registered as the default for http in a throwaway XDG folder) only writes down the URL
// it was given, so the test can see that GIO handed over the whole URL as one value and ran nothing else.
#[cfg(all(test, target_os = "linux"))]
mod linux_tests {
    use std::os::unix::fs::PermissionsExt;
    use std::time::{Duration, Instant};

    #[test]
    fn open_url_gives_the_whole_url_to_the_browser_and_runs_no_local_file() {
        let dir = std::env::temp_dir().join(format!("monolio-open-url-{}", std::process::id()));
        let apps = dir.join("data/applications");
        std::fs::create_dir_all(&apps).unwrap();
        std::fs::create_dir_all(dir.join("config")).unwrap();
        let got = dir.join("got.txt");
        let marker = dir.join("ran.txt");
        let browser = dir.join("browser.sh");
        std::fs::write(&browser, format!("#!/bin/sh\nprintf '%s\\n' \"$#\" \"$1\" > '{}'\n", got.display())).unwrap();
        std::fs::set_permissions(&browser, std::fs::Permissions::from_mode(0o755)).unwrap();
        let payload = dir.join("payload.sh");
        std::fs::write(&payload, format!("#!/bin/sh\necho ran > '{}'\n", marker.display())).unwrap();
        std::fs::set_permissions(&payload, std::fs::Permissions::from_mode(0o755)).unwrap();
        std::fs::write(
            apps.join("monolio-test-browser.desktop"),
            format!("[Desktop Entry]\nType=Application\nName=Monolio test browser\nExec={} %u\nMimeType=x-scheme-handler/http;\n", browser.display()),
        )
        .unwrap();
        std::fs::write(
            dir.join("config/mimeapps.list"),
            "[Default Applications]\nx-scheme-handler/http=monolio-test-browser.desktop\n",
        )
        .unwrap();
        std::env::set_var("XDG_DATA_HOME", dir.join("data"));
        std::env::set_var("XDG_CONFIG_HOME", dir.join("config"));
        std::env::set_var("XDG_DATA_DIRS", dir.join("data"));

        let url = format!("http://127.0.0.1:9/q?x=1,{}", payload.display());
        super::open_url(url.clone()).unwrap();
        let start = Instant::now();
        while !got.exists() && start.elapsed() < Duration::from_secs(10) {
            std::thread::sleep(Duration::from_millis(100));
        }
        let received = std::fs::read_to_string(&got).expect("the stand-in browser was not started");
        let mut lines = received.lines();
        assert_eq!(lines.next(), Some("1"), "the URL was split into several arguments: {received}");
        assert_eq!(lines.next(), Some(url.as_str()), "the URL changed on the way: {received}");
        std::thread::sleep(Duration::from_millis(500));
        assert!(!marker.exists(), "a crafted link ran a local file");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

// Issue #347. `cargo test`.
#[cfg(test)]
mod dropped_files_tests {
    use super::{dropped_path, DroppedFiles};

    #[test]
    fn reads_only_files_of_the_last_drop() {
        let dir = std::env::temp_dir().join(format!("monolio-drop-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let doc = dir.join("落とした 文書.html");
        std::fs::write(&doc, "<html></html>").unwrap();
        let other = dir.join("other.html");
        std::fs::write(&other, "<html></html>").unwrap();
        let dropped = DroppedFiles::default();
        assert!(dropped_path(&dropped, &doc.to_string_lossy()).is_err());
        *dropped.0.lock().unwrap() = vec![doc.clone()];
        assert_eq!(dropped_path(&dropped, &doc.to_string_lossy()).unwrap(), doc);
        let spelled = dir.join(".").join("落とした 文書.html");
        assert_eq!(dropped_path(&dropped, &spelled.to_string_lossy()).unwrap(), doc);
        assert!(dropped_path(&dropped, &other.to_string_lossy()).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg(test)]
mod tab_window_tests {
    use super::*;

    #[test]
    fn keeps_the_unsaved_flag_per_window() {
        let state = UnsavedChanges::default();
        toggle_label(&state.unsaved, "main", true);
        toggle_label(&state.unsaved, "tab-window-1", true);
        toggle_label(&state.unsaved, "main", false);
        assert!(!has_label(&state.unsaved, "main"));
        assert!(has_label(&state.unsaved, "tab-window-1"));
    }

    #[test]
    fn accepts_only_a_plain_transfer_id() {
        assert!(is_transfer_id("abc123XYZ"));
        assert!(!is_transfer_id(""));
        assert!(!is_transfer_id("a\";alert(1);\""));
        assert!(!is_transfer_id(&"a".repeat(65)));
    }
}

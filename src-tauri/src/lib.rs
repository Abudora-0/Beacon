use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use regex::Regex;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};

const IDENTIFIER: &str = "com.beacon.desktop";
const HIDDEN_FLAG: &str = "--hidden";

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// A command that never flashes a console window.
fn hidden_command(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[derive(Serialize, Clone)]
struct ProjectInfo {
    name: String,
    path: String,
    framework: String,
    dev_script: Option<String>,
    scripts: HashMap<String, String>,
    favicon: Option<String>,
    /// "npm" (has package.json, started via `npm run <script>`) or
    /// "static" (a plain index.html folder, served by our own tiny
    /// built-in file server since there's no dev script to run).
    kind: String,
    /// "npm" | "yarn" | "pnpm" | "bun", whichever one actually owns this
    /// project, so `<package_manager> run <script>` is used to start it
    /// instead of always assuming npm (a pnpm-workspace script like
    /// `pnpm --filter x dev` still runs fine under `npm run dev`, but a
    /// project that expects `yarn`/`pnpm` semantics for the run itself
    /// needs the real binary). Unused for "static" projects.
    package_manager: String,
    /// Beacon's own source folder, which it must not launch.
    is_self: bool,
    /// Declares dependencies but has none installed.
    needs_install: bool,
}

/// A running static-file-server project. Parallels `RunningProcess` but
/// there's no OS child process to track, just a background thread we
/// signal to stop via `stop_flag`.
struct StaticServer {
    port: u16,
    started_at: u64,
    stop_flag: Arc<AtomicBool>,
}

type StaticServerMap = Mutex<HashMap<String, StaticServer>>;

#[derive(Serialize, Clone)]
struct RunningInfo {
    path: String,
    /// `None` for static projects, which run inside Beacon.
    pid: Option<u32>,
    port: Option<u16>,
    script: String,
    started_at: u64,
    installing: bool,
}

#[derive(Serialize, Clone)]
struct StartResult {
    pid: Option<u32>,
    started_at: u64,
}

#[derive(Serialize, Clone)]
struct ProcStat {
    path: String,
    cpu: f32,
    mem_mb: f64,
}

struct RunningProcess {
    pid: u32,
    port: Option<u16>,
    script: String,
    started_at: u64,
    /// Set just before we deliberately kill this process, so the waiter
    /// thread can tell an intentional stop apart from a crash.
    stopping: bool,
    /// Set when the process's own output mentions its port is already
    /// taken, so we can surface a clearer reason than "crashed".
    port_conflict: bool,
    conflict_port: Option<u16>,
    /// A dependency install rather than a server: exiting cleanly is success.
    install: bool,
}

type ProcessMap = Mutex<HashMap<String, RunningProcess>>;
type SysState = Mutex<System>;

#[derive(Serialize, Clone)]
struct LogPayload {
    path: String,
    line: String,
}

#[derive(Serialize, Clone)]
struct PortPayload {
    path: String,
    port: u16,
}

#[derive(Serialize, Clone)]
struct ExitPayload {
    path: String,
    unexpected: bool,
    reason: Option<String>,
    code: Option<i32>,
    /// The port that was taken, when the output named it.
    port: Option<u16>,
    install: bool,
}

/// Finds the port in a server's startup output: a local URL, or a phrase such
/// as "listening on port 5000".
fn detect_port(line: &str) -> Option<u16> {
    static URL: OnceLock<Regex> = OnceLock::new();
    static PHRASE: OnceLock<Regex> = OnceLock::new();
    static SERVICE: OnceLock<Regex> = OnceLock::new();
    let url = URL.get_or_init(|| {
        Regex::new(r"(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})").unwrap()
    });
    // A server often prints the database it connects to before its own address.
    let service = SERVICE.get_or_init(|| {
        Regex::new(r"(?i)\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?)://\S*").unwrap()
    });
    let phrase = PHRASE.get_or_init(|| {
        Regex::new(
            r"(?i)\b(?:listening|running|started|serving|ready)\b.{0,40}?(?:\bport\s*:?\s*|\s:)(\d{2,5})\b",
        )
        .unwrap()
    });
    let line = service.replace_all(line, "");
    url.captures(&line)
        .or_else(|| phrase.captures(&line))
        .and_then(|c| c[1].parse().ok())
}

fn port_conflict_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)EADDRINUSE|address already in use|port .* is already in use|already running on port")
            .unwrap()
    })
}

/// The port named in an "already in use" message.
fn taken_port(line: &str) -> Option<u16> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(
            r"(?i)(?:(?:EADDRINUSE|address already in use).*:|port\s+|on port\s+)(\d{2,5})\b",
        )
        .unwrap()
    });
    if !port_conflict_regex().is_match(line) {
        return None;
    }
    re.captures(line).and_then(|c| c[1].parse().ok())
}

fn strip_ansi(line: &str) -> String {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"\x1b\[[0-9;?]*[A-Za-z]|\x1b\]8;;[^\x07]*\x07").unwrap());
    re.replace_all(line, "").to_string()
}

fn detect_framework(deps: &HashMap<String, serde_json::Value>) -> String {
    let has = |k: &str| deps.contains_key(k);
    if has("next") {
        "Next.js"
    } else if has("nuxt") {
        "Nuxt"
    } else if has("@remix-run/react") {
        "Remix"
    } else if has("astro") {
        "Astro"
    } else if has("@sveltejs/kit") {
        "SvelteKit"
    } else if has("svelte") {
        "Svelte"
    } else if has("@angular/core") {
        "Angular"
    } else if has("react-scripts") {
        "React (CRA)"
    } else if has("react") && has("vite") {
        "React (Vite)"
    } else if has("vue") {
        "Vue"
    } else if has("react") {
        "React"
    } else if has("@nestjs/core") {
        "NestJS"
    } else if has("express") {
        "Express"
    } else if has("fastify") {
        "Fastify"
    } else if has("vite") {
        "Vite"
    } else if has("@tauri-apps/api") {
        "Tauri"
    } else if has("electron") {
        "Electron"
    } else {
        "Node"
    }
    .to_string()
}

// Covers flat layouts, Next.js App Router (with or without a `src/`
// directory), common monorepo/static-asset conventions, and Tauri
// desktop apps (whose real icon lives under src-tauri/icons/, not any
// web-style favicon path, this is also where Beacon's own icon lives).
const FAVICON_DIRS: &[&str] = &[
    "",
    "public/",
    "static/",
    "app/",
    "src/app/",
    "src/",
    "src-tauri/icons/",
];
const FAVICON_FILES: &[&str] = &[
    "favicon.svg",
    "favicon.ico",
    "favicon.png",
    "icon.svg",
    "icon.png",
    "icon.ico",
];

// Skip anything bigger than this rather than reading+base64-encoding a
// multi-MB brand logo into every scan, a real favicon is always tiny.
const MAX_FAVICON_BYTES: u64 = 512 * 1024;

fn read_favicon_bytes(path: &Path) -> Option<Vec<u8>> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() == 0 || meta.len() > MAX_FAVICON_BYTES {
        return None;
    }
    std::fs::read(path).ok()
}

fn favicon_mime(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        _ => "image/x-icon",
    }
}

/// Extracts the `href` of the first `<link rel="...icon...">` tag found in
/// `html`. Handles either quote style around attribute values (SVG data
/// URIs routinely contain literal single quotes inside a double-quoted
/// href, which a naive `[^"']*` pattern would truncate on).
fn html_favicon_href(html: &str) -> Option<String> {
    static LINK_RE: OnceLock<Regex> = OnceLock::new();
    let link_re = LINK_RE.get_or_init(|| Regex::new(r"(?is)<link\b([^>]*)>").unwrap());
    static REL_RE: OnceLock<Regex> = OnceLock::new();
    let rel_re = REL_RE
        .get_or_init(|| Regex::new(r#"(?i)\brel\s*=\s*(?:"[^"]*icon[^"]*"|'[^']*icon[^']*')"#).unwrap());
    static HREF_RE: OnceLock<Regex> = OnceLock::new();
    let href_re =
        HREF_RE.get_or_init(|| Regex::new(r#"(?i)\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')"#).unwrap());

    for cap in link_re.captures_iter(html) {
        let attrs = &cap[1];
        if !rel_re.is_match(attrs) {
            continue;
        }
        if let Some(h) = href_re.captures(attrs) {
            if let Some(href) = h.get(1).or_else(|| h.get(2)) {
                return Some(href.as_str().to_string());
            }
        }
    }
    None
}

// Bundlers like Vite/CRA serve everything under `public/` at the site
// root, so `index.html` commonly references e.g. `/vite.svg` even though
// the file physically lives at `<project>/public/vite.svg`. Retried in
// order after the direct root-relative resolution fails.
const HTML_ASSET_FALLBACK_DIRS: &[&str] = &["public/"];

/// Many plain HTML projects (no build step) inline their favicon directly
/// as a `data:` URI on the `<link rel="icon">` tag rather than shipping a
/// separate file, or point it at a relative path we didn't already try.
/// Parses `html_path` for that tag and resolves whatever it finds.
fn favicon_from_html(html_path: &Path, root: &Path) -> Option<String> {
    let html = std::fs::read_to_string(html_path).ok()?;
    let href = html_favicon_href(&html)?;
    if href.starts_with("data:") {
        return Some(href);
    }
    if href.starts_with("http://") || href.starts_with("https://") || href.starts_with("//") {
        return None;
    }
    let clean = href.split(['?', '#']).next().unwrap_or(&href);
    let clean = clean.trim_start_matches('/');

    let mut candidates = vec![root.join(clean)];
    for dir in HTML_ASSET_FALLBACK_DIRS {
        candidates.push(root.join(dir).join(clean));
    }

    for path in candidates {
        if let Some(bytes) = read_favicon_bytes(&path) {
            if let Some(uri) = favicon_data_uri(bytes, &path) {
                return Some(uri);
            }
        }
    }
    None
}

// Known "unmodified scaffold" favicons. If a resolved icon's bytes match one
// of these byte-for-byte, the project never replaced its framework's stock
// icon, which is exactly why unrelated projects that also never customized
// it end up looking identical in the dashboard. Treated the same as having
// no favicon at all, so the UI falls back to a colored initial-letter avatar
// instead of a misleading default logo.
//
// The legacy Vite icon is checked directly against this repo's own leftover
// `public/vite.svg` scaffold file via `include_bytes!` (Beacon itself was
// originally scaffolded with `npm create vite`), guaranteed byte-accurate,
// no hash to keep in sync. The rest are SHA-256 digests of each tool's
// official default template asset, computed once from upstream sources.
const DEFAULT_VITE_SVG_LEGACY: &[u8] = include_bytes!("../../public/vite.svg");

const DEFAULT_FAVICON_HASHES: &[&str] = &[
    // Vite (current), create-vite/template-react-ts/public/favicon.svg
    "61bc9a161de58248288e6905425d7180f0624c2865007b97d763fdac12043a66",
    // Create React App, cra-template/template/public/logo192.png
    "c386396ec70db3608075b5fbfaac4ab1ccaa86ba05a68ab393ec551eb66c3e00",
    // Create React App, cra-template/template/public/favicon.ico
    "3d10f7da6c603178340081668c4ac5b3ae9743ca9a262ab0fcd312fbb9f48bdd",
    // Next.js (App Router), create-next-app/templates/app/ts/app/favicon.ico
    "c28fdd2a4f31e2dc64f653962286da5c82a4cdfc518b242d32812c624e9a19a4",
];

fn is_default_scaffold_icon(bytes: &[u8]) -> bool {
    if bytes == DEFAULT_VITE_SVG_LEGACY {
        return true;
    }
    use sha2::{Digest, Sha256};
    let digest = format!("{:x}", Sha256::digest(bytes));
    DEFAULT_FAVICON_HASHES.contains(&digest.as_str())
}

/// Turns favicon bytes into a data URI, unless they're an unmodified
/// default scaffold icon, in which case this returns `None` so the caller
/// keeps looking (or falls back to no icon at all).
fn favicon_data_uri(bytes: Vec<u8>, path: &Path) -> Option<String> {
    if is_default_scaffold_icon(&bytes) {
        return None;
    }
    let mime = favicon_mime(path);
    Some(format!("data:{};base64,{}", mime, BASE64.encode(bytes)))
}

fn find_favicon(dir: &Path) -> Option<String> {
    for d in FAVICON_DIRS {
        for f in FAVICON_FILES {
            let path = dir.join(format!("{d}{f}"));
            if let Some(bytes) = read_favicon_bytes(&path) {
                if let Some(uri) = favicon_data_uri(bytes, &path) {
                    return Some(uri);
                }
            }
        }
    }
    // Fall back to parsing an inline/relative <link rel="icon"> straight
    // out of the HTML, very common for simple static projects.
    for candidate in ["index.html", "public/index.html"] {
        if let Some(icon) = favicon_from_html(&dir.join(candidate), dir) {
            return Some(icon);
        }
    }
    None
}

const PACKAGE_MANAGERS: &[&str] = &["npm", "pnpm", "yarn", "bun"];

/// Figures out which package manager actually owns this project, so it can
/// be started with the right binary instead of always assuming npm.
/// Corepack's `packageManager` field in package.json (e.g. "pnpm@9.15.4")
/// is authoritative when present; otherwise fall back to whichever
/// lockfile is on disk.
fn detect_package_manager(dir: &Path, pkg: &serde_json::Value) -> Option<String> {
    let declared = pkg
        .get("packageManager")
        .and_then(|v| v.as_str())
        .and_then(|v| v.split('@').next())
        .filter(|name| PACKAGE_MANAGERS.contains(name));
    if let Some(name) = declared {
        return Some(name.to_string());
    }
    [
        ("pnpm-lock.yaml", "pnpm"),
        ("yarn.lock", "yarn"),
        ("bun.lockb", "bun"),
        ("bun.lock", "bun"),
        ("package-lock.json", "npm"),
    ]
    .iter()
    .find(|(file, _)| dir.join(file).is_file())
    .map(|(_, name)| name.to_string())
}

fn read_package_json(dir: &Path) -> Option<serde_json::Value> {
    let raw = std::fs::read_to_string(dir.join("package.json")).ok()?;
    serde_json::from_str(&raw).ok()
}

fn is_beacon_source(dir: &Path) -> bool {
    std::fs::read_to_string(dir.join("src-tauri/tauri.conf.json"))
        .is_ok_and(|conf| conf.contains(IDENTIFIER))
}

/// Workspace members use the `node_modules` hoisted to a folder above them.
fn has_installed_dependencies(dir: &Path) -> bool {
    dir.ancestors()
        .take(3)
        .any(|d| d.join("node_modules").is_dir() || d.join(".pnp.cjs").is_file())
}

fn read_project(dir: &Path) -> Option<ProjectInfo> {
    let pkg = read_package_json(dir)?;

    let mut deps: HashMap<String, serde_json::Value> = HashMap::new();
    for key in ["dependencies", "devDependencies"] {
        if let Some(obj) = pkg.get(key).and_then(|v| v.as_object()) {
            for (k, v) in obj {
                deps.insert(k.clone(), v.clone());
            }
        }
    }

    let scripts: HashMap<String, String> = pkg
        .get("scripts")
        .and_then(|v| v.as_object())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                .collect()
        })
        .unwrap_or_default();

    let dev_script = ["dev", "start", "serve"]
        .iter()
        .find(|s| scripts.contains_key(**s))
        .map(|s| s.to_string());

    // Use the actual folder name rather than package.json's "name" field,
    // that field is often stale (set once at scaffold time) or a scoped/
    // slugified value that no longer matches what's on disk, which confuses
    // users who renamed the folder after creating the project.
    let name = dir.file_name().unwrap_or_default().to_string_lossy().to_string();

    let package_manager = detect_package_manager(dir, &pkg).unwrap_or_else(|| "npm".to_string());

    Some(ProjectInfo {
        name,
        path: dir.to_string_lossy().to_string(),
        needs_install: !deps.is_empty() && !has_installed_dependencies(dir),
        framework: detect_framework(&deps),
        dev_script,
        scripts,
        favicon: find_favicon(dir),
        kind: "npm".to_string(),
        package_manager,
        is_self: is_beacon_source(dir),
    })
}

/// The package at `dir`, plus the runnable packages nested inside it when it is
/// a workspace root or has no dev script of its own.
fn read_package_tree(dir: &Path, excluded: &HashSet<String>) -> Vec<ProjectInfo> {
    let Some(root) = read_project(dir) else {
        return Vec::new();
    };
    let is_workspace = dir.join("pnpm-workspace.yaml").is_file()
        || read_package_json(dir).is_some_and(|pkg| pkg.get("workspaces").is_some());
    if !is_workspace && root.dev_script.is_some() {
        return vec![root];
    }

    let mut nested = scan_dir(dir, 3, excluded);
    nested.retain(|p| p.kind == "npm" && p.dev_script.is_some());
    if nested.is_empty() {
        return vec![root];
    }

    let keep_root = root.dev_script.is_some();
    let only_child = !keep_root && nested.len() == 1;
    for project in nested.iter_mut() {
        // Workspace members share the root's lockfile.
        let path = Path::new(&project.path);
        if read_package_json(path).and_then(|pkg| detect_package_manager(path, &pkg)).is_none() {
            project.package_manager = root.package_manager.clone();
        }
        project.name = if only_child {
            root.name.clone()
        } else {
            format!("{} ({})", root.name, project.name)
        };
    }
    if keep_root {
        nested.insert(0, root);
    }
    nested
}

/// A plain folder with an index.html and no package.json, a static
/// HTML/CSS/JS site with no build tooling, started via our own tiny
/// built-in file server rather than `npm run <script>`.
fn read_static_project(dir: &Path) -> Option<ProjectInfo> {
    if !dir.join("index.html").is_file() {
        return None;
    }
    let name = dir.file_name().unwrap_or_default().to_string_lossy().to_string();
    Some(ProjectInfo {
        name,
        path: dir.to_string_lossy().to_string(),
        framework: "HTML/CSS/JS".to_string(),
        dev_script: None,
        scripts: HashMap::new(),
        favicon: find_favicon(dir),
        kind: "static".to_string(),
        package_manager: "npm".to_string(),
        is_self: false,
        needs_install: false,
    })
}

// Folder names that are meaningful inside a project but say nothing on
// their own in a flat dashboard list, two unrelated repos that both use
// a frontend/backend split would otherwise show two identically-named
// "frontend" cards. Matched case-insensitively against the literal
// subfolder name.
const GENERIC_NAMES: &[&str] = &[
    "frontend", "backend", "client", "server", "web", "app", "api", "ui",
    "src", "admin", "dashboard", "core", "www",
];

fn is_generic_name(name: &str) -> bool {
    GENERIC_NAMES.contains(&name.to_lowercase().as_str())
}

fn normalize_path(p: &Path) -> String {
    p.to_string_lossy().to_lowercase().replace('/', "\\")
}

/// Counts `dir`'s immediate subdirectories, ignoring node_modules and
/// dotfolders, used to tell a single-project "wrapper" folder (a couple
/// of items: the real code + maybe a README/notes file) apart from a
/// category folder that just happens to hold only one npm project among
/// many non-npm siblings.
fn count_subdirs(dir: &Path) -> usize {
    std::fs::read_dir(dir)
        .map(|entries| {
            entries
                .flatten()
                .filter(|e| {
                    e.path().is_dir()
                        && !e.file_name().to_string_lossy().starts_with('.')
                        && e.file_name() != "node_modules"
                })
                .count()
        })
        .unwrap_or(0)
}

/// Scans `dir` for projects, up to `depth` levels down. Returns the
/// projects found directly within `dir`'s subtree (not including `dir`
/// itself, which the caller already checked).
///
/// A folder with its own package.json is an npm project (see
/// `read_package_tree` for workspaces). Otherwise we recurse *first*
/// (when depth allows) and only fall back to treating `dir` itself as a
/// static (index.html) project if recursion turned up nothing deeper, or only
/// static pages (then both are listed).
/// This matters because a category folder (e.g. "HTML CSS JS Projects"
/// holding 30 unrelated demo folders) can itself have a stray top-level
/// index.html, a landing/index page for the whole collection, which
/// must not shadow the real projects nested one level below it.
///
/// If `dir` has no package.json of its own, its subtree contains exactly
/// one project nested deeper inside it, AND `dir` itself is a tight
/// single-purpose wrapper (few subdirectories, e.g. a folder named
/// "Veloci" whose real npm root ended up at "Veloci/app"), that project
/// is renamed to `dir`'s own folder name, that's almost always the
/// meaningful, user-chosen project name, whereas the deeply nested
/// folder ("app", "frontend", a lowercase slug, ...) is just scaffold
/// structure. The subdirectory-count check keeps this from misfiring on
/// a real category folder that just happens to contain only one project
/// among many unrelated siblings.
fn scan_dir(dir: &Path, depth: u32, excluded: &HashSet<String>) -> Vec<ProjectInfo> {
    let mut found = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return found;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.')
            || matches!(name.as_str(), "node_modules" | "dist" | "build" | "target")
        {
            continue;
        }
        if excluded.contains(&normalize_path(&path)) {
            continue;
        }
        if path.join("package.json").is_file() {
            found.extend(read_package_tree(&path, excluded));
            continue;
        }
        let mut nested = if depth > 1 {
            scan_dir(&path, depth - 1, excluded)
        } else {
            Vec::new()
        };
        if nested.is_empty() {
            if let Some(info) = read_static_project(&path) {
                found.push(info);
            }
        } else {
            // A site with pages in subfolders: list it as well as them.
            let site = nested
                .iter()
                .all(|p| p.kind == "static")
                .then(|| read_static_project(&path))
                .flatten();
            if site.is_none() && nested.len() == 1 && count_subdirs(&path) <= 3 {
                nested[0].name = name.clone();
            } else {
                // Several sibling projects under one wrapper folder (e.g. a
                // frontend/backend split), a generically-named one on its
                // own is ambiguous once it's flattened into the dashboard's
                // single project list, so tag it with the wrapper's name.
                for project in nested.iter_mut() {
                    if is_generic_name(&project.name) {
                        project.name = format!("{} ({})", name, project.name);
                    }
                }
            }
            found.extend(site);
            found.append(&mut nested);
        }
    }
    found
}

// Async so a large folder never blocks the window.
#[tauri::command]
async fn scan_projects(root: String, excluded: Vec<String>) -> Result<Vec<ProjectInfo>, String> {
    let root_path = Path::new(&root);
    if !root_path.is_dir() {
        return Err(format!("Folder not found: {}", root));
    }
    let excluded_set: HashSet<String> =
        excluded.iter().map(|p| normalize_path(Path::new(p))).collect();

    let mut results = Vec::new();
    // The chosen folder may itself be a project rather than a folder of projects.
    if root_path.join("package.json").is_file() {
        results.extend(read_package_tree(root_path, &excluded_set));
    } else if let Some(info) = read_static_project(root_path) {
        results.push(info);
    }
    // Deep enough to handle "category / wrapper-folder / actual-project"
    // layouts (common when a project's real root got nested a level
    // deeper than its containing folder) without being a real perf cost,
    // node_modules and dotfolders are always skipped.
    results.extend(scan_dir(root_path, 5, &excluded_set));
    // A workspace chosen as the root is found by both passes; keep the first.
    let mut seen = HashSet::new();
    results.retain(|p| seen.insert(p.path.clone()));
    results.sort_by_key(|p| p.name.to_lowercase());

    Ok(results)
}

/// A dev server printing its port banner doesn't mean it's accepting
/// connections yet (it may still be compiling the first request). Poll the
/// port briefly on a background thread before telling the frontend it's
/// ready, so a click on "Open"/"Preview" is less likely to land on a bare
/// connection refusal. Bounded so a port that never becomes reachable some
/// other way doesn't leave the UI stuck at "detecting port…" forever, it's
/// still announced once the window elapses, just without that extra
/// confidence. Re-checks that the project is still running before emitting,
/// so a project that crashed mid-verification doesn't get resurrected by a
/// stale port event racing the exit event.
fn spawn_port_verifier(app: AppHandle, path: String, port: u16) {
    std::thread::spawn(move || {
        // Newer Node resolves `localhost` to ::1 first, so try both loopbacks.
        let addrs: [SocketAddr; 2] = [
            ([127, 0, 0, 1], port).into(),
            ([0, 0, 0, 0, 0, 0, 0, 1], port).into(),
        ];
        let deadline = Instant::now() + Duration::from_secs(6);
        while Instant::now() < deadline
            && !addrs
                .iter()
                .any(|a| TcpStream::connect_timeout(a, Duration::from_millis(250)).is_ok())
        {
            std::thread::sleep(Duration::from_millis(300));
        }
        let still_running = app.state::<ProcessMap>().lock().unwrap().contains_key(&path);
        if still_running {
            let _ = app.emit("project-port", PortPayload { path, port });
        }
    });
}

fn handle_output_line(app: &AppHandle, path: &str, line: String) {
    let mut found_port = None;
    if let Some(proc) = app.state::<ProcessMap>().lock().unwrap().get_mut(path) {
        if proc.port.is_none() && !proc.install {
            proc.port = detect_port(&line);
            found_port = proc.port;
        }
        if port_conflict_regex().is_match(&line) {
            proc.port_conflict = true;
            proc.conflict_port = proc.conflict_port.or_else(|| taken_port(&line));
        }
    }
    if let Some(port) = found_port {
        spawn_port_verifier(app.clone(), path.to_string(), port);
    }
    let _ = app.emit("project-log", LogPayload { path: path.to_string(), line });
}

/// Forwards one output pipe to the UI. Reads bytes rather than `lines()`
/// because Windows tools often print in the OEM code page, not UTF-8.
fn spawn_reader(app: AppHandle, path: String, pipe: impl Read + Send + 'static, done: mpsc::Sender<()>) {
    std::thread::spawn(move || {
        let mut reader = BufReader::new(pipe);
        let mut buf = Vec::new();
        while matches!(reader.read_until(b'\n', &mut buf), Ok(n) if n > 0) {
            let line = strip_ansi(String::from_utf8_lossy(&buf).trim_end());
            handle_output_line(&app, &path, line);
            buf.clear();
        }
        let _ = done.send(());
    });
}

/// Reports the exit once the process ends. The readers get a moment to drain
/// first, but not forever: grandchildren can keep the pipes open.
fn spawn_waiter(app: AppHandle, path: String, mut child: Child, drained: mpsc::Receiver<()>) {
    std::thread::spawn(move || {
        let code = child.wait().ok().and_then(|status| status.code());
        for _ in 0..2 {
            if drained.recv_timeout(Duration::from_secs(1)).is_err() {
                break;
            }
        }
        let removed = app.state::<ProcessMap>().lock().unwrap().remove(&path);
        let Some(proc) = removed else { return };
        let installed = proc.install && code == Some(0);
        let unexpected = !proc.stopping && !installed;
        let reason = match () {
            _ if !unexpected => None,
            _ if proc.install => Some("install_failed"),
            _ if proc.port_conflict => Some("port_conflict"),
            _ => Some("crashed"),
        };
        let _ = app.emit(
            "project-exited",
            ExitPayload {
                path,
                unexpected,
                reason: reason.map(str::to_string),
                code,
                port: proc.conflict_port,
                install: proc.install,
            },
        );
    });
}

fn port_flag_regex() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r"^(?:cross-env\s+(?:\w+=\S+\s+)+)?(?:npx\s+)?(?:vite(?:\s+(?:dev|serve|preview)\b|\s+-|\s*$)|next\s+(?:dev|start)\b|astro\s+(?:dev|preview)\b|nuxi?\s+dev\b|ng\s+serve\b|webpack\s+serve\b|webpack-dev-server\b|vue-cli-service\s+serve\b|react-router\s+dev\b)",
        )
        .unwrap()
    })
}

/// Vite and friends ignore the PORT variable, so a port override also has to be
/// passed as a flag. Returns `None` when `command` takes no such flag.
fn port_args(command: &str, package_manager: &str, port: u16) -> Option<Vec<String>> {
    // Appended arguments land on the last command of a chain.
    let last = command.rsplit(['&', ';', '|']).next().unwrap_or(command).trim();
    let already_set = last
        .split_whitespace()
        .any(|a| a == "-p" || a.starts_with("--port"));
    if already_set || !port_flag_regex().is_match(last) {
        return None;
    }
    let mut args = vec!["--port".to_string(), port.to_string()];
    // npm needs `--` to forward flags; the others pass them through as they are.
    if package_manager == "npm" {
        args.insert(0, "--".to_string());
    }
    Some(args)
}

fn package_command(path: &str, package_manager: &str, args: &[&str]) -> Result<Command, String> {
    if !PACKAGE_MANAGERS.contains(&package_manager) {
        return Err(format!("Unknown package manager: {package_manager}"));
    }
    let mut cmd = hidden_command("cmd");
    cmd.args(["/C", package_manager])
        .args(args)
        .current_dir(path)
        .env("NO_COLOR", "1")
        .env_remove("FORCE_COLOR")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null());
    Ok(cmd)
}

/// Spawns `cmd` for the project at `path` and streams its output and exit.
fn spawn_tracked(
    app: &AppHandle,
    path: String,
    mut cmd: Command,
    script: String,
    install: bool,
) -> Result<StartResult, String> {
    // Held across the spawn so two quick clicks can't start the project twice,
    // and so the entry exists before any output arrives.
    let state: State<'_, ProcessMap> = app.state();
    let mut map = state.lock().unwrap();
    if map.contains_key(&path) {
        return Err("Project is already running".into());
    }
    let mut child = cmd.spawn().map_err(|e| format!("Failed to start: {e}"))?;
    let pid = child.id();
    let started_at = now_ms();
    map.insert(
        path.clone(),
        RunningProcess {
            pid,
            port: None,
            script,
            started_at,
            stopping: false,
            port_conflict: false,
            conflict_port: None,
            install,
        },
    );
    drop(map);

    let (done, drained) = mpsc::channel();
    if let Some(out) = child.stdout.take() {
        spawn_reader(app.clone(), path.clone(), out, done.clone());
    }
    if let Some(err) = child.stderr.take() {
        spawn_reader(app.clone(), path.clone(), err, done);
    }
    spawn_waiter(app.clone(), path, child, drained);

    Ok(StartResult { pid: Some(pid), started_at })
}

fn do_start(
    app: &AppHandle,
    path: String,
    script: String,
    package_manager: String,
    port: Option<u16>,
) -> Result<StartResult, String> {
    let mut cmd = package_command(&path, &package_manager, &["run", &script])?;
    if let Some(p) = port {
        cmd.env("PORT", p.to_string());
        let command = read_package_json(Path::new(&path))
            .and_then(|pkg| pkg["scripts"][&script].as_str().map(str::to_string));
        if let Some(args) = command.and_then(|c| port_args(&c, &package_manager, p)) {
            cmd.args(args);
        }
    }
    spawn_tracked(app, path, cmd, script, false)
}

#[tauri::command]
fn install_dependencies(
    app: AppHandle,
    path: String,
    package_manager: String,
) -> Result<StartResult, String> {
    let cmd = package_command(&path, &package_manager, &["install"])?;
    spawn_tracked(&app, path, cmd, "install".to_string(), true)
}

#[tauri::command]
fn start_project(
    app: AppHandle,
    path: String,
    script: String,
    package_manager: String,
    port: Option<u16>,
) -> Result<StartResult, String> {
    do_start(&app, path, script, package_manager, port)
}

fn static_mime(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css",
        "js" | "mjs" => "text/javascript",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        _ => "application/octet-stream",
    }
}

fn url_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok();
            if let Some(byte) = hex.and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(byte);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

/// Resolves a URL path against `root`, rejecting anything that could escape the
/// project folder. Directory-like requests (empty path, or a path pointing at a
/// real directory) fall back to index.html.
fn resolve_static_path(root: &Path, url_path: &str) -> Option<PathBuf> {
    let decoded = url_decode(url_path.split('?').next().unwrap_or("/"));
    let mut file_path = root.to_path_buf();
    for seg in decoded.split('/') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        // On Windows a backslash or drive letter would also leave `root`.
        if seg == ".." || seg.contains(['\\', ':']) {
            return None;
        }
        file_path.push(seg);
    }
    if file_path.is_dir() {
        file_path.push("index.html");
    }
    Some(file_path)
}

/// A folder asked for without its slash has to redirect, or the relative links
/// on its index page resolve one level too high.
fn folder_redirect(root: &Path, raw_path: &str) -> Option<String> {
    let url_path = raw_path.split(['?', '#']).next().unwrap_or("/");
    if url_path.ends_with('/') || url_path.ends_with("index.html") {
        return None;
    }
    resolve_static_path(root, url_path)?
        .ends_with("index.html")
        // One leading slash, so the target can't be read as another host.
        .then(|| format!("/{}/", url_path.trim_start_matches('/')))
}

fn handle_static_request(mut stream: TcpStream, root: &Path, app: &AppHandle, log_path: &str) {
    stream
        .set_read_timeout(Some(std::time::Duration::from_secs(5)))
        .ok();
    let mut buf = [0u8; 8192];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let request = String::from_utf8_lossy(&buf[..n]);
    let first_line = request.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("GET");
    let raw_path = parts.next().unwrap_or("/");

    if let Some(location) = folder_redirect(root, raw_path) {
        let _ = write!(
            stream,
            "HTTP/1.1 301 Moved Permanently\r\nLocation: {location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        );
        return;
    }

    let Some(file_path) = resolve_static_path(root, raw_path) else {
        let _ = stream.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        return;
    };

    let (status_line, content_type, body) = match std::fs::read(&file_path) {
        Ok(bytes) => ("HTTP/1.1 200 OK", static_mime(&file_path), bytes),
        Err(_) => (
            "HTTP/1.1 404 Not Found",
            "text/plain; charset=utf-8",
            b"404 Not Found".to_vec(),
        ),
    };

    let _ = app.emit(
        "project-log",
        LogPayload {
            path: log_path.to_string(),
            line: format!("{method} {raw_path} -> {}", &status_line[9..12]),
        },
    );

    let header = format!(
        "{status_line}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(header.as_bytes());
    if method != "HEAD" {
        let _ = stream.write_all(&body);
    }
}

fn serve_static(app: AppHandle, path: String, listener: TcpListener, stop_flag: Arc<AtomicBool>) {
    let root = PathBuf::from(&path);
    // Blocks while idle; stopping sets the flag and then connects to wake it.
    for stream in listener.incoming() {
        if stop_flag.load(Ordering::Relaxed) {
            break;
        }
        let Ok(stream) = stream else {
            std::thread::sleep(Duration::from_millis(50));
            continue;
        };
        let root = root.clone();
        let app = app.clone();
        let path = path.clone();
        std::thread::spawn(move || handle_static_request(stream, &root, &app, &path));
    }
    // Freed before the exit is announced, so a restart can bind the same port.
    drop(listener);
    let state: State<'_, StaticServerMap> = app.state();
    state.lock().unwrap().remove(&path);
    let _ = app.emit(
        "project-exited",
        ExitPayload { path, unexpected: false, reason: None, code: None, port: None, install: false },
    );
}

fn do_start_static(app: &AppHandle, path: String, port: Option<u16>) -> Result<StartResult, String> {
    {
        let state: State<'_, ProcessMap> = app.state();
        let sstate: State<'_, StaticServerMap> = app.state();
        if state.lock().unwrap().contains_key(&path) || sstate.lock().unwrap().contains_key(&path)
        {
            return Err("Project is already running".into());
        }
    }

    let addr = format!("127.0.0.1:{}", port.unwrap_or(0));
    let listener = TcpListener::bind(&addr).map_err(|e| match port {
        Some(p) => format!("Port {p} is already in use"),
        None => format!("Failed to start: {e}"),
    })?;
    let bound_port = listener
        .local_addr()
        .map_err(|e| format!("Failed to start: {}", e))?
        .port();
    let started_at = now_ms();
    let stop_flag = Arc::new(AtomicBool::new(false));

    {
        let sstate: State<'_, StaticServerMap> = app.state();
        sstate.lock().unwrap().insert(
            path.clone(),
            StaticServer { port: bound_port, started_at, stop_flag: stop_flag.clone() },
        );
    }

    let app2 = app.clone();
    let path2 = path.clone();
    std::thread::spawn(move || serve_static(app2, path2, listener, stop_flag));

    let _ = app.emit("project-port", PortPayload { path: path.clone(), port: bound_port });

    Ok(StartResult { pid: None, started_at })
}

#[tauri::command]
fn start_static_project(app: AppHandle, path: String, port: Option<u16>) -> Result<StartResult, String> {
    do_start_static(&app, path, port)
}

fn do_stop_static(app: &AppHandle, path: &str) -> Result<(), String> {
    let port = {
        let sstate: State<'_, StaticServerMap> = app.state();
        let map = sstate.lock().unwrap();
        let server = map.get(path).ok_or("Project is not running")?;
        server.stop_flag.store(true, Ordering::Relaxed);
        server.port
    };
    let _ = TcpStream::connect(("127.0.0.1", port));
    Ok(())
}

#[tauri::command]
fn stop_static_project(app: AppHandle, path: String) -> Result<(), String> {
    do_stop_static(&app, &path)
}

/// Ends each process with everything it started.
fn kill_trees(pids: &[u32]) {
    if pids.is_empty() {
        return;
    }
    let mut cmd = hidden_command("taskkill");
    for pid in pids {
        cmd.args(["/PID", &pid.to_string()]);
    }
    let _ = cmd.args(["/T", "/F"]).output();
}

fn do_stop(app: &AppHandle, path: &str) -> Result<(), String> {
    let state: State<'_, ProcessMap> = app.state();
    let pid = {
        let mut map = state.lock().unwrap();
        let proc = map.get_mut(path).ok_or("Project is not running")?;
        proc.stopping = true;
        proc.pid
    };
    // taskkill /T kills the whole npm -> node tree; the waiter thread then
    // removes the entry and emits the exit event.
    kill_trees(&[pid]);
    Ok(())
}

// Async: taskkill takes long enough to freeze the window.
#[tauri::command]
async fn stop_project(app: AppHandle, path: String) -> Result<(), String> {
    do_stop(&app, &path)
}

#[tauri::command]
fn get_running(state: State<'_, ProcessMap>, static_state: State<'_, StaticServerMap>) -> Vec<RunningInfo> {
    let mut result: Vec<RunningInfo> = state
        .lock()
        .unwrap()
        .iter()
        .map(|(path, proc)| RunningInfo {
            path: path.clone(),
            pid: Some(proc.pid),
            port: proc.port,
            script: proc.script.clone(),
            started_at: proc.started_at,
            installing: proc.install,
        })
        .collect();
    result.extend(static_state.lock().unwrap().iter().map(|(path, s)| RunningInfo {
        path: path.clone(),
        pid: None,
        port: Some(s.port),
        script: "static".to_string(),
        started_at: s.started_at,
        installing: false,
    }));
    result
}

/// `root` followed by all of its descendants.
fn process_tree(root: Pid, children: &HashMap<Pid, Vec<Pid>>) -> Vec<Pid> {
    let mut tree = vec![root];
    let mut i = 0;
    while i < tree.len() {
        for &child in children.get(&tree[i]).into_iter().flatten() {
            // A reused parent PID can form a loop.
            if !tree.contains(&child) {
                tree.push(child);
            }
        }
        i += 1;
    }
    tree
}

/// CPU and memory per project, summed over its process tree: the process we
/// spawn is only `cmd.exe`, and the real server is a node process below it.
#[tauri::command]
async fn get_process_stats(app: AppHandle) -> Vec<ProcStat> {
    let roots: Vec<(String, Pid)> = app
        .state::<ProcessMap>()
        .lock()
        .unwrap()
        .iter()
        .map(|(path, proc)| (path.clone(), Pid::from_u32(proc.pid)))
        .collect();
    if roots.is_empty() {
        return Vec::new();
    }

    let sys: State<'_, SysState> = app.state();
    let mut system = sys.lock().unwrap();
    system.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_cpu().with_memory(),
    );
    let mut children: HashMap<Pid, Vec<Pid>> = HashMap::new();
    for (pid, process) in system.processes() {
        if let Some(parent) = process.parent() {
            children.entry(parent).or_default().push(*pid);
        }
    }
    // sysinfo counts 100% per core; Task Manager counts 100% for the machine.
    let cores = std::thread::available_parallelism().map_or(1, |n| n.get()) as f32;

    roots
        .into_iter()
        .map(|(path, root)| {
            let (cpu, memory) = process_tree(root, &children)
                .iter()
                .filter_map(|pid| system.process(*pid))
                .fold((0.0, 0), |(cpu, memory), p| (cpu + p.cpu_usage(), memory + p.memory()));
            ProcStat {
                path,
                cpu: cpu / cores,
                mem_mb: memory as f64 / 1024.0 / 1024.0,
            }
        })
        .collect()
}

/// The process listening on `port`, read from `netstat -ano` output.
fn listening_pid(netstat: &str, port: u16) -> Option<u32> {
    let suffix = format!(":{port}");
    netstat.lines().find_map(|line| {
        let fields: Vec<&str> = line.split_whitespace().collect();
        let [proto, local, foreign, .., pid] = fields.as_slice() else {
            return None;
        };
        // Listeners have no peer. The state column is translated on some
        // versions of Windows, so it isn't checked.
        let listening = *proto == "TCP" && foreign.ends_with(":0");
        (listening && local.ends_with(&suffix)).then(|| pid.parse().ok())?
    })
}

fn port_pid(port: u16) -> Option<u32> {
    let out = hidden_command("netstat").arg("-ano").output().ok()?;
    listening_pid(&String::from_utf8_lossy(&out.stdout), port)
}

#[derive(Serialize)]
struct PortOwner {
    pid: u32,
    name: String,
}

#[tauri::command]
async fn port_owner(app: AppHandle, port: u16) -> Option<PortOwner> {
    let pid = port_pid(port)?;
    let sys: State<'_, SysState> = app.state();
    let mut system = sys.lock().unwrap();
    let id = Pid::from_u32(pid);
    system.refresh_processes(ProcessesToUpdate::Some(&[id]), true);
    let name = system
        .process(id)
        .map_or_else(|| "another program".to_string(), |p| p.name().to_string_lossy().to_string());
    Some(PortOwner { pid, name })
}

/// Ends the process holding `port`, after the user has confirmed which one.
#[tauri::command]
async fn free_port(port: u16, pid: u32) -> Result<(), String> {
    if port_pid(port) != Some(pid) {
        return Err(format!("Port {port} is no longer held by that process."));
    }
    // 0 and 4 belong to Windows, and our own PID means a static server here.
    if pid <= 4 || pid == std::process::id() {
        return Err("Beacon won't end that process.".into());
    }
    kill_trees(&[pid]);
    for _ in 0..20 {
        if port_pid(port).is_none() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(format!("Port {port} is still in use. Ending it may need administrator rights."))
}

/// Open Windows Terminal in the project folder, or a command prompt without it.
#[tauri::command]
fn open_terminal(path: String) -> Result<(), String> {
    // Windows Terminal reads a bare ; as the start of another command.
    let folder = path.replace(';', "\\;");
    if Command::new("wt").arg("-d").arg(folder).spawn().is_ok() {
        return Ok(());
    }
    let mut cmd = Command::new("cmd");
    cmd.current_dir(&path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
        cmd.creation_flags(CREATE_NEW_CONSOLE);
    }
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open a terminal: {e}"))
}

/// Open the project folder in VS Code (`code .`).
#[tauri::command]
async fn open_in_editor(path: String) -> Result<(), String> {
    // `cmd /C code` spawns fine even when `code` is missing, so check first.
    let installed = hidden_command("where")
        .arg("code")
        .output()
        .is_ok_and(|out| out.status.success());
    if !installed {
        return Err("VS Code's `code` command was not found on your PATH.".into());
    }
    hidden_command("cmd")
        .args(["/C", "code", "."])
        .current_dir(&path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open VS Code: {e}"))
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn tray_stop_all(app: &AppHandle) {
    let state: State<'_, ProcessMap> = app.state();
    let paths: Vec<String> = state.lock().unwrap().keys().cloned().collect();
    for path in paths {
        let _ = do_stop(app, &path);
    }
    let sstate: State<'_, StaticServerMap> = app.state();
    let spaths: Vec<String> = sstate.lock().unwrap().keys().cloned().collect();
    for path in spaths {
        let _ = do_stop_static(app, &path);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin registered. If Beacon is launched again
        // while an instance is already running (e.g. hidden in the tray),
        // this fires in the *original* instance instead of starting a
        // second one, so relaunching from the Start Menu / desktop icon
        // is always a reliable way to bring the window back.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![HIDDEN_FLAG]),
        ))
        .manage(ProcessMap::default())
        .manage(StaticServerMap::default())
        .manage(SysState::new(System::new()))
        .invoke_handler(tauri::generate_handler![
            scan_projects,
            start_project,
            stop_project,
            start_static_project,
            stop_static_project,
            get_running,
            get_process_stats,
            open_in_editor,
            open_terminal,
            install_dependencies,
            port_owner,
            free_port,
            quit_app
        ])
        .setup(|app| {
            // Started with Windows: stay in the tray until asked for.
            if std::env::args().any(|a| a == HIDDEN_FLAG) {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }

            let show_item = MenuItem::with_id(app, "show", "Show Beacon", true, None::<&str>)?;
            let start_all_item =
                MenuItem::with_id(app, "start_all", "Start Servers", true, None::<&str>)?;
            let stop_all_item =
                MenuItem::with_id(app, "stop_all", "Stop All Servers", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Beacon", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &show_item,
                    &PredefinedMenuItem::separator(app)?,
                    &start_all_item,
                    &stop_all_item,
                    &PredefinedMenuItem::separator(app)?,
                    &quit_item,
                ],
            )?;

            let mut tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Beacon")
                // Right-click already shows the menu natively; without this,
                // some platforms also pop the menu on left-click, which
                // fights with our own left-click show/hide toggle below.
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    // The window knows the pins, scripts and port overrides.
                    "start_all" => {
                        let _ = app.emit("tray-start", ());
                    }
                    "stop_all" => {
                        let app = app.clone();
                        std::thread::spawn(move || tray_stop_all(&app));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    // A tray click fires this event on both button-down and
                    // button-up, matching unconditionally toggled the
                    // window twice per click (show then immediately hide
                    // again), which looked like nothing happened. Only act
                    // on the left-button release.
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("main") {
                            let visible = w.is_visible().unwrap_or(false);
                            if visible {
                                let _ = w.hide();
                            } else {
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            if let Some(window) = app.get_webview_window("main") {
                let window_clone = window.clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = window_clone.hide();
                    }
                });
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                // Kill every dev server we spawned so nothing is orphaned.
                let state: State<'_, ProcessMap> = app.state();
                let pids: Vec<u32> = state
                    .lock()
                    .unwrap()
                    .values()
                    .map(|p| p.pid)
                    .collect();
                kill_trees(&pids);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp_test_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("beacon-test-{name}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write_package_json(dir: &Path, name: &str) {
        fs::write(
            dir.join("package.json"),
            format!(
                r#"{{"name":"{name}","scripts":{{"dev":"vite"}},"dependencies":{{"react":"^18","vite":"^5"}}}}"#
            ),
        )
        .unwrap();
    }

    #[test]
    fn generic_name_detection_is_case_insensitive() {
        assert!(is_generic_name("frontend"));
        assert!(is_generic_name("Frontend"));
        assert!(is_generic_name("BACKEND"));
        assert!(!is_generic_name("my-cool-app"));
        assert!(!is_generic_name(""));
    }

    #[test]
    fn sibling_generic_projects_get_disambiguated() {
        let root = temp_test_dir("siblings");
        let wrapper = root.join("PortfolioSite");
        fs::create_dir_all(wrapper.join("frontend")).unwrap();
        fs::create_dir_all(wrapper.join("backend")).unwrap();
        write_package_json(&wrapper.join("frontend"), "frontend");
        write_package_json(&wrapper.join("backend"), "backend");

        let excluded = HashSet::new();
        let found = scan_dir(&root, 5, &excluded);

        let mut names: Vec<String> = found.iter().map(|p| p.name.clone()).collect();
        names.sort();
        assert_eq!(names, vec!["PortfolioSite (backend)", "PortfolioSite (frontend)"]);

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn non_generic_sibling_names_are_untouched() {
        let root = temp_test_dir("siblings-named");
        let wrapper = root.join("Monorepo");
        fs::create_dir_all(wrapper.join("shop-storefront")).unwrap();
        fs::create_dir_all(wrapper.join("shop-admin")).unwrap();
        write_package_json(&wrapper.join("shop-storefront"), "shop-storefront");
        write_package_json(&wrapper.join("shop-admin"), "shop-admin");

        let excluded = HashSet::new();
        let found = scan_dir(&root, 5, &excluded);

        let mut names: Vec<String> = found.iter().map(|p| p.name.clone()).collect();
        names.sort();
        assert_eq!(names, vec!["shop-admin", "shop-storefront"]);

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn single_nested_project_still_uses_wrapper_name() {
        let root = temp_test_dir("single-nested");
        let wrapper = root.join("Veloci");
        fs::create_dir_all(wrapper.join("app")).unwrap();
        write_package_json(&wrapper.join("app"), "app");

        let excluded = HashSet::new();
        let found = scan_dir(&root, 5, &excluded);

        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Veloci");

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_static_site_is_listed_along_with_its_subpages() {
        let root = temp_test_dir("static-site");
        fs::create_dir_all(root.join("portfolio/about")).unwrap();
        fs::write(root.join("portfolio/index.html"), "").unwrap();
        fs::write(root.join("portfolio/about/index.html"), "").unwrap();

        let mut names: Vec<String> =
            scan_dir(&root, 5, &HashSet::new()).into_iter().map(|p| p.name).collect();
        names.sort();
        assert_eq!(names, ["about", "portfolio"]);

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn ports_are_read_from_urls_and_phrases() {
        assert_eq!(detect_port("Local:   http://localhost:5173/"), Some(5173));
        assert_eq!(detect_port("Server listening on port 5000"), Some(5000));
        assert_eq!(detect_port("API running at port: 8080"), Some(8080));
        assert_eq!(detect_port("listening on :4000"), Some(4000));
        assert_eq!(detect_port("Port 3000 is in use, trying another one..."), None);
        assert_eq!(detect_port("ready in 1200 ms"), None);
        assert_eq!(detect_port("Connected to postgres://me:pw@localhost:5432/shop"), None);
        assert_eq!(detect_port("redis://127.0.0.1:6379 ok, http://localhost:3000"), Some(3000));
    }

    #[test]
    fn port_flag_is_added_only_to_commands_that_take_it() {
        assert_eq!(port_args("vite", "npm", 4000).unwrap(), ["--", "--port", "4000"]);
        assert_eq!(port_args("tsc && vite --host", "pnpm", 4000).unwrap(), ["--port", "4000"]);
        assert!(port_args("next dev", "yarn", 4000).is_some());
        assert!(port_args("node server.js", "npm", 4000).is_none());
        assert!(port_args("vite build", "npm", 4000).is_none());
        assert!(port_args("vite --port 3000", "npm", 4000).is_none());
    }

    #[test]
    fn static_paths_cannot_leave_the_root() {
        let root = Path::new("C:\\site");
        assert!(resolve_static_path(root, "/css/app.css").is_some());
        assert!(resolve_static_path(root, "/../secret").is_none());
        assert!(resolve_static_path(root, "/..%5C..%5Csecret").is_none());
        assert!(resolve_static_path(root, "/C:/Windows/win.ini").is_none());
        assert!(resolve_static_path(root, "/%\u{e9}").is_some());
    }

    #[test]
    fn folders_redirect_to_their_slash() {
        let root = temp_test_dir("redirect");
        fs::create_dir_all(root.join("docs")).unwrap();

        assert_eq!(folder_redirect(&root, "/docs"), Some("/docs/".to_string()));
        assert_eq!(folder_redirect(&root, "//docs?a=1"), Some("/docs/".to_string()));
        assert_eq!(folder_redirect(&root, "/docs/"), None);
        assert_eq!(folder_redirect(&root, "/app.css"), None);

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn workspace_packages_are_listed_with_the_root_package_manager() {
        let root = temp_test_dir("workspace");
        let repo = root.join("shop");
        fs::create_dir_all(repo.join("packages/storefront")).unwrap();
        fs::write(repo.join("package.json"), r#"{"workspaces":["packages/*"]}"#).unwrap();
        fs::write(repo.join("pnpm-lock.yaml"), "").unwrap();
        write_package_json(&repo.join("packages/storefront"), "storefront");

        let found = scan_dir(&root, 5, &HashSet::new());

        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "shop");
        assert_eq!(found[0].package_manager, "pnpm");

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn process_tree_includes_grandchildren_once() {
        let pid = Pid::from_u32;
        let children = HashMap::from([(pid(1), vec![pid(2)]), (pid(2), vec![pid(3), pid(1)])]);
        assert_eq!(process_tree(pid(1), &children), [pid(1), pid(2), pid(3)]);
    }

    #[test]
    fn taken_ports_are_read_from_error_messages() {
        let node = "Error: listen EADDRINUSE: address already in use :::3000";
        assert_eq!(taken_port(node), Some(3000));
        assert_eq!(taken_port("listen EADDRINUSE 127.0.0.1:8080"), Some(8080));
        assert_eq!(taken_port("Port 5173 is already in use"), Some(5173));
        assert_eq!(taken_port("Something is already running on port 4000."), Some(4000));
        assert_eq!(taken_port("Server listening on port 5000"), None);
    }

    #[test]
    fn only_the_listening_socket_owns_a_port() {
        let netstat = "
  Proto  Local Address          Foreign Address        State           PID
  TCP    127.0.0.1:51000        127.0.0.1:3000         ESTABLISHED     111
  TCP    0.0.0.0:30000          0.0.0.0:0              LISTENING       222
  TCP    [::]:3000              [::]:0                 LISTENING       333
  UDP    0.0.0.0:3000           *:*                                    444";
        assert_eq!(listening_pid(netstat, 3000), Some(333));
        assert_eq!(listening_pid(netstat, 4000), None);
    }

    #[test]
    fn missing_dependencies_are_noticed() {
        let root = temp_test_dir("deps");
        let project = root.join("a/b/app");
        fs::create_dir_all(&project).unwrap();
        fs::write(project.join("package.json"), r#"{"dependencies":{"vite":"^7"}}"#).unwrap();

        assert!(read_project(&project).unwrap().needs_install);
        fs::create_dir_all(root.join("a/node_modules")).unwrap();
        assert!(!read_project(&project).unwrap().needs_install);

        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn default_vite_favicon_is_suppressed() {
        assert!(is_default_scaffold_icon(DEFAULT_VITE_SVG_LEGACY));
        assert!(!is_default_scaffold_icon(b"<svg>a totally custom logo</svg>"));
    }
}

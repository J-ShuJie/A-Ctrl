use base64::engine::general_purpose::STANDARD as BASE64_ENGINE;
use base64::Engine as _;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs::{self, File},
    io::{self, Read, Write},
    path::{Component, Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use time::{format_description::well_known::Rfc3339, OffsetDateTime};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const SCHEMA_VERSION: u32 = 1;
const DEFAULT_WORKSPACE_NAME: &str = "A-Ctrl Workspace";
const DEFAULT_WORKSPACE_FOLDER: &str = "Default";
const PORTABLE_DATA_FOLDER: &str = "data";
const PORTABLE_WORKSPACES_FOLDER: &str = "Workspaces";
const PORTABLE_TMP_FOLDER: &str = "tmp";
const PORTABLE_UI_PACKS_FOLDER: &str = "ui-packs";
const PORTABLE_WEBVIEW_FOLDER: &str = "webview";
const DEFAULT_EXPORT_FOLDER: &str = "exports";
const WORKSPACE_FILE_NAME: &str = "workspace.toml";
const SETTINGS_FILE_NAME: &str = "settings.toml";
const EXPORT_PROGRESS_EVENT: &str = "record-export-progress";
const IMPORT_ASSET_PROGRESS_EVENT: &str = "import-asset-progress";
const MAX_REMOTE_ASSET_DOWNLOAD_BYTES: u64 = 512 * 1024 * 1024;
const MAX_PACKAGE_ZIP_FILES: usize = 10_000;
const MAX_PACKAGE_ZIP_FILE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_PACKAGE_ZIP_TOTAL_BYTES: u64 = 2 * 1024 * 1024 * 1024;
const MAX_UI_PACK_ZIP_FILES: usize = 500;
const MAX_UI_PACK_FILE_BYTES: u64 = 10 * 1024 * 1024;
const MAX_UI_PACK_TOTAL_BYTES: u64 = 50 * 1024 * 1024;

#[derive(Default)]
pub struct PersistenceState {
    lock: Mutex<()>,
}

pub(crate) fn portable_data_dir<R: tauri::Runtime>(_app: &AppHandle<R>) -> io::Result<PathBuf> {
    Ok(portable_root_dir()?.join(PORTABLE_DATA_FOLDER))
}

pub(crate) fn portable_workspaces_dir<R: tauri::Runtime>(
    app: &AppHandle<R>,
) -> io::Result<PathBuf> {
    Ok(portable_data_dir(app)?.join(PORTABLE_WORKSPACES_FOLDER))
}

pub(crate) fn portable_webview_data_dir<R: tauri::Runtime>(
    app: &AppHandle<R>,
) -> io::Result<PathBuf> {
    Ok(portable_data_dir(app)?.join(PORTABLE_WEBVIEW_FOLDER))
}

pub(crate) fn portable_tmp_dir<R: tauri::Runtime>(app: &AppHandle<R>) -> io::Result<PathBuf> {
    Ok(portable_data_dir(app)?.join(PORTABLE_TMP_FOLDER))
}

pub(crate) fn portable_ui_packs_dir<R: tauri::Runtime>(app: &AppHandle<R>) -> io::Result<PathBuf> {
    Ok(portable_data_dir(app)?.join(PORTABLE_UI_PACKS_FOLDER))
}

#[derive(Debug, Clone)]
struct PersistenceContext {
    data_dir: PathBuf,
    workspace_dir: PathBuf,
    settings_path: PathBuf,
}

include!("commands.rs");

include!("models.rs");

include!("context.rs");

include!("settings.rs");

include!("snapshot.rs");

include!("package.rs");

include!("detail_word_export.rs");

include!("import_files.rs");

include!("package_io.rs");

include!("ui_pack.rs");

include!("remote_asset.rs");

include!("fs_transfer.rs");

include!("conversions.rs");

include!("assets.rs");

include!("fal_share.rs");

include!("xiaoyunque_share.rs");

include!("fs_utils.rs");

#[cfg(test)]
mod tests;

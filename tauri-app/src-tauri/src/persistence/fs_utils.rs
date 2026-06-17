fn build_folder_path_map(folders: &[FolderNodeDto]) -> HashMap<String, Vec<String>> {
    let folder_lookup = folders
        .iter()
        .map(|folder| (folder.id.as_str(), folder))
        .collect::<HashMap<_, _>>();
    let mut paths = HashMap::new();

    for folder in folders {
        let mut path = Vec::new();
        let mut current = Some(folder.id.as_str());
        while let Some(folder_id) = current {
            let Some(node) = folder_lookup.get(folder_id) else {
                break;
            };
            path.push(node.name.clone());
            current = node.parent_id.as_deref();
        }
        path.reverse();
        paths.insert(folder.id.clone(), path);
    }

    paths
}

fn normalize_folder_orders(folders: &mut [FolderNodeDto]) {
    let mut next_order_by_parent = HashMap::<Option<String>, i64>::new();

    for folder in folders.iter_mut() {
        let parent_key = folder.parent_id.clone();
        let next_order = next_order_by_parent.entry(parent_key).or_insert(10);

        if let Some(order) = folder.order {
            *next_order = (*next_order).max(order + 10);
        } else {
            folder.order = Some(*next_order);
            *next_order += 10;
        }
    }
}

fn normalize_session_orders(sessions: &mut [SessionFolderDto]) {
    let mut next_order_by_project = HashMap::<String, i64>::new();

    for session in sessions.iter_mut() {
        let project_key = session.project_id.clone();
        let next_order = next_order_by_project.entry(project_key).or_insert(10);

        if let Some(order) = session.order {
            *next_order = (*next_order).max(order + 10);
        } else {
            session.order = Some(*next_order);
            *next_order += 10;
        }
    }
}

fn normalize_record_orders(records: &mut [GenerationRecordDto]) {
    let mut next_order_by_session = HashMap::<String, i64>::new();

    for record in records.iter_mut() {
        let session_key = record.session_id.clone();
        let next_order = next_order_by_session.entry(session_key).or_insert(10);

        if let Some(order) = record.order {
            *next_order = (*next_order).max(order + 10);
        } else {
            record.order = Some(*next_order);
            *next_order += 10;
        }
    }
}

fn build_project_folder_map(folders: &[FolderNodeDto]) -> HashMap<String, String> {
    let mut map = HashMap::new();
    for folder in folders {
        for project_id in &folder.linked_project_ids {
            map.insert(project_id.clone(), folder.id.clone());
        }
    }
    map
}

fn prune_stale_item_dirs(items_dir: &Path, retained_ids: &HashSet<String>) -> io::Result<()> {
    if !items_dir.exists() {
        return Ok(());
    }

    for entry in fs::read_dir(items_dir)? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            continue;
        }
        let id = entry.file_name().to_string_lossy().into_owned();
        if retained_ids.contains(&id) {
            continue;
        }
        fs::remove_dir_all(entry.path())?;
    }

    Ok(())
}

fn prune_asset_dir(
    asset_dir: &Path,
    retained_paths: &HashSet<String>,
    dir_name: &str,
) -> io::Result<()> {
    if !asset_dir.exists() {
        return Ok(());
    }

    for entry in fs::read_dir(asset_dir)? {
        let entry = entry?;
        if !entry.file_type()?.is_file() {
            continue;
        }
        let relative = format!("{dir_name}/{}", entry.file_name().to_string_lossy());
        if retained_paths.contains(&relative) {
            continue;
        }
        fs::remove_file(entry.path())?;
    }

    Ok(())
}

fn write_toml_file<T: Serialize>(path: &Path, value: &T) -> io::Result<()> {
    let content = toml::to_string_pretty(value)
        .map_err(|error| io::Error::new(io::ErrorKind::Other, error.to_string()))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    atomic_write_text(path, &content)
}

fn atomic_write_text(path: &Path, content: &str) -> io::Result<()> {
    let tmp_path = temp_path_for(path);
    let mut file = File::create(&tmp_path)?;
    file.write_all(content.as_bytes())?;
    file.sync_all()?;
    drop(file);

    backup_existing_file(path)?;
    if let Err(error) = replace_file(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(error);
    }
    sync_parent_dir(path)?;
    Ok(())
}

fn temp_path_for(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("write");
    path.with_file_name(format!(".{file_name}.{}.tmp", std::process::id()))
}

fn backup_path_for(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("backup");
    path.with_file_name(format!("{file_name}.bak"))
}

fn backup_existing_file(path: &Path) -> io::Result<()> {
    if path.exists() {
        fs::copy(path, backup_path_for(path))?;
    }
    Ok(())
}

#[cfg(windows)]
fn replace_file(from: &Path, to: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
    };

    let from_wide = from
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect::<Vec<_>>();
    let to_wide = to
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect::<Vec<_>>();
    let flags = MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH;
    let replaced = unsafe { MoveFileExW(from_wide.as_ptr(), to_wide.as_ptr(), flags) };

    if replaced == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
fn replace_file(from: &Path, to: &Path) -> io::Result<()> {
    fs::rename(from, to)
}

#[cfg(unix)]
fn sync_parent_dir(path: &Path) -> io::Result<()> {
    if let Some(parent) = path.parent() {
        File::open(parent)?.sync_all()?;
    }
    Ok(())
}

#[cfg(not(unix))]
fn sync_parent_dir(_path: &Path) -> io::Result<()> {
    Ok(())
}

fn unique_asset_filename(
    asset_dir: &Path,
    asset: &AssetAttachmentDto,
    retained_paths: &HashSet<String>,
) -> String {
    let original_name = asset
        .original_file_name
        .clone()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| asset.name.clone());
    let sanitized = sanitize_file_name(&original_name);
    let path = Path::new(&sanitized);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("asset");
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");

    let mut candidate = sanitized.clone();
    let mut index = 2;
    while asset_dir.join(&candidate).exists()
        || retained_paths.contains(&format!("outputs/{candidate}"))
        || retained_paths.contains(&format!("inputs/{candidate}"))
    {
        candidate = if extension.is_empty() {
            format!("{stem}-{index}")
        } else {
            format!("{stem}-{index}.{extension}")
        };
        index += 1;
    }

    candidate
}

fn sanitize_file_name(name: &str) -> String {
    let cleaned = name
        .chars()
        .map(|character| match character {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => character,
        })
        .collect::<String>()
        .trim()
        .to_string();
    if cleaned.is_empty() {
        "asset.bin".to_string()
    } else {
        cleaned
    }
}

fn infer_storage(asset: &AssetAttachmentDto) -> &'static str {
    if asset
        .embedded_data_base64
        .as_ref()
        .or(asset.embedded_base64.as_ref())
        .is_some()
    {
        "internal"
    } else if asset
        .relative_path
        .as_ref()
        .is_some_and(|value| !value.trim().is_empty())
    {
        "internal"
    } else {
        "external"
    }
}

fn normalize_timestamp(value: &str) -> String {
    if value.trim().is_empty() {
        return now_rfc3339();
    }
    value.to_string()
}

fn now_rfc3339() -> String {
    OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string())
}

fn compact_timestamp_for_id() -> String {
    let now = OffsetDateTime::now_utc();
    format!("{}-{}", now.unix_timestamp(), now.nanosecond())
}

fn non_empty(value: String) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn to_string_error(error: io::Error) -> String {
    error.to_string()
}

fn io_other(error: impl ToString) -> io::Error {
    io::Error::new(io::ErrorKind::Other, error.to_string())
}

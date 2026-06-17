const UI_PACK_MANIFEST_FILE_NAME: &str = "manifest.json";
const UI_PACK_INSTALL_METADATA_FILE_NAME: &str = ".actrl-ui-install.json";
const UI_PACK_READABLE_JSON_FILES: &[&str] = &[
    "manifest.json",
    "tokens.json",
    "surfaces.json",
    "components.json",
    "states.json",
    "motion.json",
    "patterns.json",
    "presets.json",
];
const UI_PACK_ALLOWED_EXTENSIONS: &[&str] =
    &["json", "png", "jpg", "jpeg", "webp", "woff", "woff2", "ttf", "otf"];
const UI_PACK_TEXT_EXTENSIONS: &[&str] = &["json"];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UiPackManifestCore {
    #[serde(rename = "type")]
    pack_type: String,
    schema_version: u32,
    id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UiPackInstallMetadataFile {
    installed_at: String,
}

pub fn import_ui_pack_from_path(
    data_dir: &Path,
    package_path: &str,
) -> io::Result<UiPackInstallResultDto> {
    let package_path = package_path.trim();
    if package_path.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "ui pack package path is required",
        ));
    }

    let import_root = data_dir
        .join(PORTABLE_TMP_FOLDER)
        .join("ui-packs")
        .join(format!("ui-pack-{}", compact_timestamp_for_id()));
    fs::create_dir_all(&import_root)?;

    let result = (|| {
        extract_ui_pack_zip_to_dir(Path::new(package_path), &import_root)?;
        let manifest = read_and_validate_ui_pack_manifest(&import_root)?;
        validate_ui_pack_text_files(&import_root)?;

        let core = parse_ui_pack_manifest_core(&manifest)?;
        let installed_at = now_rfc3339();
        write_ui_pack_install_metadata(&import_root, &installed_at)?;
        let packs_dir = data_dir.join(PORTABLE_UI_PACKS_FOLDER);
        fs::create_dir_all(&packs_dir)?;
        let target_dir = ui_pack_dir_from_id(data_dir, &core.id)?;
        let replacing_dir = data_dir
            .join(PORTABLE_TMP_FOLDER)
            .join("ui-packs")
            .join(format!(
                "replaced-{}-{}",
                core.id,
                compact_timestamp_for_id()
            ));

        if replacing_dir.exists() {
            fs::remove_dir_all(&replacing_dir)?;
        }
        if target_dir.exists() {
            fs::rename(&target_dir, &replacing_dir)?;
        }
        if let Err(error) = fs::rename(&import_root, &target_dir) {
            if replacing_dir.exists() {
                let _ = fs::rename(&replacing_dir, &target_dir);
            }
            return Err(error);
        }
        if replacing_dir.exists() {
            fs::remove_dir_all(&replacing_dir)?;
        }

        Ok(UiPackInstallResultDto {
            summary: ui_pack_summary_from_manifest(core.id, &manifest, installed_at),
        })
    })();

    if result.is_err() {
        let _ = fs::remove_dir_all(&import_root);
    }

    result
}

pub fn list_ui_packs_from_data_dir(data_dir: &Path) -> io::Result<Vec<InstalledUiPackSummaryDto>> {
    let packs_dir = data_dir.join(PORTABLE_UI_PACKS_FOLDER);
    if !packs_dir.exists() {
        return Ok(Vec::new());
    }

    let mut packs = Vec::new();
    for entry in fs::read_dir(packs_dir)? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            continue;
        }
        let manifest_path = entry.path().join(UI_PACK_MANIFEST_FILE_NAME);
        let Ok(content) = fs::read_to_string(manifest_path) else {
            continue;
        };
        let Ok(manifest) = serde_json::from_str::<serde_json::Value>(&content) else {
            continue;
        };
        let Ok(core) = parse_ui_pack_manifest_core(&manifest) else {
            continue;
        };
        if entry.file_name().to_string_lossy() != core.id {
            continue;
        }
        let installed_at = read_ui_pack_installed_at(&entry.path())?;
        packs.push(ui_pack_summary_from_manifest(
            core.id,
            &manifest,
            installed_at,
        ));
    }

    packs.sort_by(|left, right| left.pack_id.cmp(&right.pack_id));
    Ok(packs)
}

pub fn remove_ui_pack_from_data_dir(data_dir: &Path, pack_id: &str) -> io::Result<()> {
    let pack_dir = ui_pack_dir_from_id(data_dir, pack_id)?;
    if pack_dir.exists() {
        fs::remove_dir_all(pack_dir)?;
    }
    Ok(())
}

pub fn read_ui_pack_file_from_data_dir(
    data_dir: &Path,
    pack_id: &str,
    relative_path: &str,
) -> io::Result<UiPackFileDto> {
    if !UI_PACK_READABLE_JSON_FILES.contains(&relative_path) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "ui pack file is not readable",
        ));
    }
    let file_path = ui_pack_file_path(data_dir, pack_id, relative_path)?;
    let content = fs::read_to_string(file_path)?;
    Ok(UiPackFileDto { content })
}

pub fn ui_pack_asset_path_from_data_dir(
    data_dir: &Path,
    pack_id: &str,
    relative_path: &str,
) -> io::Result<PathBuf> {
    ui_pack_file_path(data_dir, pack_id, relative_path)
}

fn asset_protocol_url_for_path(path: &Path) -> String {
    let encoded = percent_encode_uri_component(&path.to_string_lossy());
    #[cfg(windows)]
    {
        format!("http://asset.localhost/{encoded}")
    }
    #[cfg(not(windows))]
    {
        format!("asset://localhost/{encoded}")
    }
}

fn extract_ui_pack_zip_to_dir(package_path: &Path, target_dir: &Path) -> io::Result<()> {
    let file = File::open(package_path)?;
    let mut archive = ZipArchive::new(file).map_err(zip_to_io_error)?;
    if archive.len() > MAX_UI_PACK_ZIP_FILES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack contains too many files",
        ));
    }

    let mut file_count = 0usize;
    let mut total_uncompressed = 0u64;
    let mut has_manifest = false;

    for index in 0..archive.len() {
        let mut file = archive.by_index(index).map_err(zip_to_io_error)?;
        let Some(enclosed_name) = file.enclosed_name().map(|path| path.to_owned()) else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "ui pack contains an invalid path",
            ));
        };
        let relative_path = safe_ui_pack_relative_path(&enclosed_name.to_string_lossy())?;
        let output_path = target_dir.join(relative_path);

        if file.is_dir() {
            fs::create_dir_all(&output_path)?;
            continue;
        }

        file_count += 1;
        if file_count > MAX_UI_PACK_ZIP_FILES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "ui pack contains too many files",
            ));
        }
        validate_ui_pack_extension(&output_path)?;
        if output_path
            .file_name()
            .and_then(|value| value.to_str())
            .is_some_and(|value| value == UI_PACK_MANIFEST_FILE_NAME)
            && output_path.parent() == Some(target_dir)
        {
            has_manifest = true;
        }
        if file.size() > MAX_UI_PACK_FILE_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "ui pack file exceeds the size limit",
            ));
        }
        let declared_total = total_uncompressed.checked_add(file.size()).ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "ui pack exceeds the size limit")
        })?;
        if declared_total > MAX_UI_PACK_TOTAL_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "ui pack exceeds the size limit",
            ));
        }

        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut output = File::create(&output_path)?;
        let remaining_total = MAX_UI_PACK_TOTAL_BYTES - total_uncompressed;
        let copied = copy_with_extraction_limits(
            &mut file,
            &mut output,
            MAX_UI_PACK_FILE_BYTES,
            remaining_total,
        )?;
        total_uncompressed = total_uncompressed.checked_add(copied).ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "ui pack exceeds the size limit")
        })?;
    }

    if !has_manifest {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack manifest.json is required",
        ));
    }

    Ok(())
}

fn read_and_validate_ui_pack_manifest(root: &Path) -> io::Result<serde_json::Value> {
    let content = fs::read_to_string(root.join(UI_PACK_MANIFEST_FILE_NAME))?;
    let manifest = serde_json::from_str::<serde_json::Value>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;
    parse_ui_pack_manifest_core(&manifest)?;
    Ok(manifest)
}

fn write_ui_pack_install_metadata(root: &Path, installed_at: &str) -> io::Result<()> {
    let metadata = UiPackInstallMetadataFile {
        installed_at: installed_at.to_string(),
    };
    let content = serde_json::to_string_pretty(&metadata).map_err(io_other)?;
    fs::write(root.join(UI_PACK_INSTALL_METADATA_FILE_NAME), content)
}

fn read_ui_pack_installed_at(root: &Path) -> io::Result<String> {
    let path = root.join(UI_PACK_INSTALL_METADATA_FILE_NAME);
    if !path.exists() {
        return Ok(String::new());
    }
    let content = fs::read_to_string(path)?;
    let metadata = serde_json::from_str::<UiPackInstallMetadataFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;
    Ok(metadata.installed_at)
}

fn ui_pack_summary_from_manifest(
    pack_id: String,
    manifest: &serde_json::Value,
    installed_at: String,
) -> InstalledUiPackSummaryDto {
    InstalledUiPackSummaryDto {
        directory_name: pack_id.clone(),
        schema_version: manifest_u32_field(manifest, "schemaVersion").unwrap_or(0),
        name: manifest_string_field(manifest, "name"),
        version: manifest_string_field(manifest, "version"),
        author: manifest_string_field(manifest, "author"),
        preview: manifest_string_field(manifest, "preview"),
        default_preset_id: manifest_string_field(manifest, "defaultPresetId"),
        preset: manifest_string_field(manifest, "preset"),
        compatibility_appearance_spec: manifest
            .get("compatibility")
            .and_then(|value| value.get("appearanceSpec"))
            .and_then(serde_json::Value::as_str)
            .unwrap_or_default()
            .to_string(),
        installed_at,
        pack_id,
    }
}

fn manifest_u32_field(manifest: &serde_json::Value, key: &str) -> Option<u32> {
    manifest
        .get(key)
        .and_then(serde_json::Value::as_u64)
        .and_then(|value| u32::try_from(value).ok())
}

fn manifest_string_field(manifest: &serde_json::Value, key: &str) -> String {
    manifest
        .get(key)
        .and_then(serde_json::Value::as_str)
        .unwrap_or_default()
        .to_string()
}

fn parse_ui_pack_manifest_core(manifest: &serde_json::Value) -> io::Result<UiPackManifestCore> {
    let core = serde_json::from_value::<UiPackManifestCore>(manifest.clone())
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;
    if core.pack_type != "actrl-ui-pack" {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack manifest type is invalid",
        ));
    }
    if core.schema_version != 1 && core.schema_version != 2 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack manifest schemaVersion is invalid",
        ));
    }
    if !is_safe_ui_pack_id(&core.id) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack manifest id is invalid",
        ));
    }

    Ok(core)
}

fn validate_ui_pack_text_files(root: &Path) -> io::Result<()> {
    for file_path in collect_ui_pack_files(root)? {
        let extension = ui_pack_extension(&file_path).unwrap_or_default();
        if !UI_PACK_TEXT_EXTENSIONS.contains(&extension.as_str()) {
            continue;
        }
        let content = fs::read_to_string(&file_path)?;
        if content.contains("http://") || content.contains("https://") {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "ui pack remote resources are not allowed",
            ));
        }
    }
    Ok(())
}

fn collect_ui_pack_files(root: &Path) -> io::Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    collect_ui_pack_files_recursive(root, &mut files)?;
    Ok(files)
}

fn collect_ui_pack_files_recursive(dir: &Path, files: &mut Vec<PathBuf>) -> io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if entry.file_type()?.is_dir() {
            collect_ui_pack_files_recursive(&path, files)?;
        } else {
            files.push(path);
        }
    }
    Ok(())
}

fn ui_pack_file_path(data_dir: &Path, pack_id: &str, relative_path: &str) -> io::Result<PathBuf> {
    let pack_dir = ui_pack_dir_from_id(data_dir, pack_id)?;
    let relative = safe_ui_pack_relative_path(relative_path)?;
    let path = pack_dir.join(relative);
    validate_ui_pack_extension(&path)?;
    if !path.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "ui pack file not found",
        ));
    }
    Ok(path)
}

fn ui_pack_dir_from_id(data_dir: &Path, pack_id: &str) -> io::Result<PathBuf> {
    if !is_safe_ui_pack_id(pack_id) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "ui pack id is invalid",
        ));
    }
    Ok(data_dir.join(PORTABLE_UI_PACKS_FOLDER).join(pack_id))
}

fn safe_ui_pack_relative_path(value: &str) -> io::Result<PathBuf> {
    let mut result = PathBuf::new();
    for component in Path::new(value).components() {
        match component {
            Component::Normal(part) => result.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "ui pack contains an unsafe path",
                ));
            }
        }
    }
    if result.as_os_str().is_empty() {
        Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack path is empty",
        ))
    } else {
        Ok(result)
    }
}

fn validate_ui_pack_extension(path: &Path) -> io::Result<()> {
    let extension = ui_pack_extension(path).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack file extension is not allowed",
        )
    })?;
    if UI_PACK_ALLOWED_EXTENSIONS.contains(&extension.as_str()) {
        Ok(())
    } else {
        Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "ui pack file extension is not allowed",
        ))
    }
}

fn ui_pack_extension(path: &Path) -> Option<String> {
    path.extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase())
}

fn is_safe_ui_pack_id(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." || trimmed != value || trimmed.len() > 80 {
        return false;
    }
    trimmed
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_' | '.'))
}

fn percent_encode_uri_component(value: &str) -> String {
    let mut encoded = String::new();
    for byte in value.as_bytes() {
        if byte.is_ascii_alphanumeric() || matches!(*byte, b'-' | b'_' | b'.' | b'~') {
            encoded.push(*byte as char);
        } else {
            encoded.push_str(&format!("%{byte:02X}"));
        }
    }
    encoded
}

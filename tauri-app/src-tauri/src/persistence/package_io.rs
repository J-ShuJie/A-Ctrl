#[derive(Clone, Copy)]
struct ZipExtractionLimits {
    max_files: usize,
    max_file_bytes: u64,
    max_total_bytes: u64,
}

impl ZipExtractionLimits {
    const DEFAULT: Self = Self {
        max_files: MAX_PACKAGE_ZIP_FILES,
        max_file_bytes: MAX_PACKAGE_ZIP_FILE_BYTES,
        max_total_bytes: MAX_PACKAGE_ZIP_TOTAL_BYTES,
    };
}

fn extract_zip_to_dir(package_path: &Path, target_dir: &Path) -> io::Result<()> {
    extract_zip_to_dir_with_limits(package_path, target_dir, ZipExtractionLimits::DEFAULT)
}

fn extract_zip_to_dir_with_limits(
    package_path: &Path,
    target_dir: &Path,
    limits: ZipExtractionLimits,
) -> io::Result<()> {
    let file = File::open(package_path)?;
    let mut archive = ZipArchive::new(file).map_err(zip_to_io_error)?;
    if archive.len() > limits.max_files {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "package contains too many files",
        ));
    }

    let mut file_count = 0usize;
    let mut total_uncompressed = 0u64;
    for index in 0..archive.len() {
        let mut file = archive.by_index(index).map_err(zip_to_io_error)?;
        let Some(enclosed_name) = file.enclosed_name().map(|path| path.to_owned()) else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package contains an invalid path",
            ));
        };
        let output_path = target_dir.join(enclosed_name);

        if file.is_dir() {
            fs::create_dir_all(&output_path)?;
            continue;
        }

        file_count += 1;
        if file_count > limits.max_files {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package contains too many files",
            ));
        }
        if file.size() > limits.max_file_bytes {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package file exceeds the extraction size limit",
            ));
        }
        let declared_total = total_uncompressed.checked_add(file.size()).ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                "package exceeds the extraction size limit",
            )
        })?;
        if declared_total > limits.max_total_bytes {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package exceeds the extraction size limit",
            ));
        }

        if let Some(parent) = output_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let mut output = File::create(&output_path)?;
        let remaining_total = limits.max_total_bytes - total_uncompressed;
        let copied = copy_with_extraction_limits(
            &mut file,
            &mut output,
            limits.max_file_bytes,
            remaining_total,
        )?;
        total_uncompressed = total_uncompressed.checked_add(copied).ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                "package exceeds the extraction size limit",
            )
        })?;
    }

    Ok(())
}

fn copy_with_extraction_limits<R: Read, W: Write>(
    reader: &mut R,
    writer: &mut W,
    max_file_bytes: u64,
    max_total_remaining: u64,
) -> io::Result<u64> {
    let mut buffer = [0u8; 16 * 1024];
    let mut copied = 0u64;

    loop {
        let read = reader.read(&mut buffer)?;
        if read == 0 {
            break;
        }

        let next = copied.checked_add(read as u64).ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                "package file exceeds the extraction size limit",
            )
        })?;
        if next > max_file_bytes {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package file exceeds the extraction size limit",
            ));
        }
        if next > max_total_remaining {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package exceeds the extraction size limit",
            ));
        }

        writer.write_all(&buffer[..read])?;
        copied = next;
    }

    Ok(copied)
}

fn read_export_manifest(package_root: &Path) -> io::Result<ExportManifestFile> {
    let content = fs::read_to_string(package_root.join("manifest.toml"))?;
    toml::from_str::<ExportManifestFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))
}

fn entry_file_to_import_draft(
    entry: EntryFile,
    item_dir: &Path,
) -> io::Result<ImportedProjectDraftDto> {
    let mut import_hierarchy = entry.folder_path_snapshot.clone();
    if !entry.collection_name_snapshot.trim().is_empty() {
        import_hierarchy.push(entry.collection_name_snapshot.clone());
    }
    let builtin = entry.builtin;
    let prompt_assets = entry_assets_to_import_drafts(entry.inputs, item_dir)?;
    let result_assets = entry_assets_to_import_drafts(entry.outputs, item_dir)?;
    let custom_fields = entry
        .custom_fields
        .into_iter()
        .map(|field| record_field_to_import_draft(field, item_dir))
        .collect::<io::Result<Vec<_>>>()?;

    Ok(ImportedProjectDraftDto {
        title: entry.title,
        icon: entry.icon,
        icon_color: normalize_entity_icon_color(entry.icon_color),
        created_at: entry.created_at,
        request_id: builtin.request_id,
        prompt: builtin.prompt,
        duration: builtin.duration,
        model: builtin.model,
        platform: builtin.platform,
        generation_elapsed: builtin.generation_elapsed,
        source_account: builtin.source_account,
        json_payload: builtin.json_payload,
        result_assets,
        prompt_assets,
        detail_layout: entry.detail_layout,
        custom_fields,
        field_labels: entry.builtin_labels,
        cost_usd: Some(builtin.cost_usd),
        cost_label: non_empty(builtin.cost_label),
        endpoint: non_empty(builtin.endpoint),
        status_code: non_empty(builtin.status_code),
        runner_id: non_empty(builtin.runner_id),
        auth_method: None,
        import_hierarchy,
    })
}

fn entry_assets_to_import_drafts(
    assets: Vec<EntryAssetFile>,
    item_dir: &Path,
) -> io::Result<Vec<ImportedAssetDraftDto>> {
    assets
        .into_iter()
        .map(|asset| entry_asset_to_import_draft(asset, item_dir))
        .collect()
}

fn entry_asset_to_import_draft(
    asset: EntryAssetFile,
    item_dir: &Path,
) -> io::Result<ImportedAssetDraftDto> {
    let local_source_path = package_asset_local_source_path(item_dir, &asset)?;
    let source = if asset.source.trim().is_empty() {
        local_source_path.clone().unwrap_or_default()
    } else {
        asset.source.clone()
    };
    let original_source = non_empty(asset.original_source).or_else(|| {
        if source.starts_with("http://") || source.starts_with("https://") {
            Some(source.clone())
        } else {
            None
        }
    });
    let source_type = if source.starts_with("http://") || source.starts_with("https://") {
        "url"
    } else if local_source_path.is_some() || absolute_path_from_local_source(&source).is_some() {
        "file"
    } else {
        "text"
    };

    Ok(ImportedAssetDraftDto {
        id: asset.id,
        name: asset.name,
        kind: normalize_import_asset_kind(&asset.kind).to_string(),
        source,
        original_source,
        source_type: source_type.to_string(),
        size: non_empty(asset.size_label),
        size_bytes: asset.size_bytes,
        duration: asset.duration,
        resolution: asset.resolution,
        mime_type: asset.mime_type,
        original_file_name: non_empty(asset.original_file_name),
        checksum: asset.checksum,
        embedded_text: asset.embedded_text,
        local_source_path,
    })
}

fn package_asset_local_source_path(
    item_dir: &Path,
    asset: &EntryAssetFile,
) -> io::Result<Option<String>> {
    let path = asset.path.trim();
    if path.is_empty() {
        return Ok(None);
    }

    let relative = safe_package_relative_path(path)?;
    let source_path = item_dir.join(relative);
    if !source_path.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            format!("package asset file not found: {path}"),
        ));
    }

    Ok(Some(source_path.to_string_lossy().into_owned()))
}

fn safe_package_relative_path(value: &str) -> io::Result<PathBuf> {
    let mut result = PathBuf::new();

    for component in Path::new(value).components() {
        match component {
            Component::Normal(part) => result.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "package contains an unsafe asset path",
                ));
            }
        }
    }

    if result.as_os_str().is_empty() {
        Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "package asset path is empty",
        ))
    } else {
        Ok(result)
    }
}

fn normalize_import_asset_kind(kind: &str) -> &'static str {
    match kind.trim() {
        "video" => "video",
        "json" => "json",
        _ => "image",
    }
}

fn is_safe_package_item_id(value: &str) -> bool {
    is_safe_workspace_item_id(value)
}

fn workspace_item_dir(context: &PersistenceContext, item_id: &str) -> io::Result<PathBuf> {
    if !is_safe_workspace_item_id(item_id) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "record id contains unsafe path characters",
        ));
    }

    Ok(context.workspace_dir.join("items").join(item_id))
}

fn is_safe_workspace_item_id(value: &str) -> bool {
    let trimmed = value.trim();
    if trimmed.is_empty()
        || trimmed != value
        || trimmed == "."
        || trimmed == ".."
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains(':')
        || trimmed.chars().any(char::is_whitespace)
        || Path::new(trimmed).is_absolute()
    {
        return false;
    }

    matches!(
        Path::new(trimmed)
            .components()
            .collect::<Vec<_>>()
            .as_slice(),
        [Component::Normal(_)]
    )
}

fn record_field_to_import_draft(
    field: RecordFieldFile,
    item_dir: &Path,
) -> io::Result<ImportedCustomFieldDraftDto> {
    let assets = entry_assets_to_import_drafts(field.assets, item_dir)?;
    let children = field
        .children
        .into_iter()
        .map(|child| record_field_to_import_draft(child, item_dir))
        .collect::<io::Result<Vec<_>>>()?;

    Ok(ImportedCustomFieldDraftDto {
        id: field.id,
        label: field.label,
        value: field.value,
        original_value: non_empty(field.original_value),
        assets,
        children,
    })
}

fn read_workspace_file(context: &PersistenceContext) -> io::Result<WorkspaceFile> {
    let path = context.workspace_dir.join(WORKSPACE_FILE_NAME);
    let content = fs::read_to_string(path)?;
    toml::from_str::<WorkspaceFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))
}

fn read_entry_file(item_dir: &Path) -> io::Result<EntryFile> {
    let content = fs::read_to_string(item_dir.join("entry.toml"))?;
    toml::from_str::<EntryFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))
}

fn build_export_manifest_for_scope(
    workspace_file: &WorkspaceFile,
    scope: &str,
    target_id: &str,
    targets: &[ResolvedPackageExportTarget],
    entry_files: &[EntryFile],
) -> ExportManifestFile {
    let mut folder_ids = HashSet::new();
    for entry_file in entry_files {
        for folder in collect_folder_chain(&workspace_file.folders, &entry_file.folder_id) {
            folder_ids.insert(folder.id);
        }
    }
    for target in targets.iter().filter(|target| target.scope == "folder") {
        if let Ok(subtree_ids) =
            collect_folder_subtree_ids(&workspace_file.folders, &target.target_id)
        {
            for folder_id in subtree_ids {
                for folder in collect_folder_chain(&workspace_file.folders, &folder_id) {
                    folder_ids.insert(folder.id);
                }
            }
        }
    }

    let folders = workspace_file
        .folders
        .iter()
        .filter(|folder| folder_ids.contains(&folder.id))
        .cloned()
        .collect::<Vec<_>>();

    let mut project_ids = entry_files
        .iter()
        .map(|entry| entry.project_id.clone())
        .filter(|project_id| !project_id.trim().is_empty())
        .collect::<HashSet<_>>();
    if targets.iter().any(|target| target.scope == "folder") {
        for folder in workspace_file
            .folders
            .iter()
            .filter(|folder| folder_ids.contains(&folder.id))
        {
            for project_id in &folder.linked_project_ids {
                project_ids.insert(project_id.clone());
            }
        }
    }

    let project_buckets = workspace_file
        .project_buckets
        .iter()
        .filter(|project| project_ids.contains(&project.id))
        .cloned()
        .collect::<Vec<_>>();

    let mut collection_ids = entry_files
        .iter()
        .map(|entry| entry.collection_id.clone())
        .filter(|collection_id| !collection_id.trim().is_empty())
        .collect::<HashSet<_>>();
    for target in targets.iter().filter(|target| target.scope == "collection") {
        if !target.target_id.trim().is_empty() {
            collection_ids.insert(target.target_id.clone());
        }
    }

    let collections = workspace_file
        .collections
        .iter()
        .filter(|collection| collection_ids.contains(&collection.id))
        .cloned()
        .collect::<Vec<_>>();
    let item_ids = entry_files
        .iter()
        .map(|entry| entry.item_id.clone())
        .collect::<Vec<_>>();
    let items = entry_files
        .iter()
        .map(|entry| ExportManifestItemFile {
            item_id: entry.item_id.clone(),
            folder_id: entry.folder_id.clone(),
            project_id: entry.project_id.clone(),
            collection_id: entry.collection_id.clone(),
            order: entry.order,
        })
        .collect::<Vec<_>>();

    ExportManifestFile {
        schema_version: SCHEMA_VERSION,
        scope: scope.to_string(),
        manifest_id: format!("manifest-{}", compact_timestamp_for_id()),
        created_at: now_rfc3339(),
        source_workspace_id: workspace_file.workspace_id.clone(),
        source_workspace_name: workspace_file.name.clone(),
        root_item_id: if scope == "item" {
            target_id.to_string()
        } else {
            String::new()
        },
        root_folder_id: if scope == "folder" {
            target_id.to_string()
        } else {
            String::new()
        },
        root_collection_id: if scope == "collection" {
            target_id.to_string()
        } else {
            String::new()
        },
        targets: if scope == "bundle" {
            targets
                .iter()
                .map(|target| ExportManifestTargetFile {
                    scope: target.scope.to_string(),
                    target_id: target.target_id.clone(),
                })
                .collect()
        } else {
            Vec::new()
        },
        item_ids,
        items,
        folders,
        project_buckets,
        collections,
    }
}

fn collect_folder_chain(folders: &[FolderNodeFile], folder_id: &str) -> Vec<FolderNodeFile> {
    if folder_id.trim().is_empty() {
        return Vec::new();
    }

    let folder_map = folders
        .iter()
        .map(|folder| (folder.id.as_str(), folder))
        .collect::<HashMap<_, _>>();
    let mut ordered = Vec::new();
    let mut seen = HashSet::new();
    let mut current_id = folder_id.trim();

    while !current_id.is_empty() && seen.insert(current_id.to_string()) {
        let Some(folder) = folder_map.get(current_id) else {
            break;
        };
        ordered.push((*folder).clone());
        current_id = folder.parent_id.trim();
    }

    ordered.reverse();
    ordered
}

fn create_temp_export_dir(context: &PersistenceContext, suffix: &str) -> io::Result<PathBuf> {
    let dir = context
        .data_dir
        .join(PORTABLE_TMP_FOLDER)
        .join("exports")
        .join(format!(
            "a-ctrl-export-{}-{}",
            suffix,
            compact_timestamp_for_id()
        ));
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn create_temp_package_import_dir(app: &AppHandle) -> io::Result<PathBuf> {
    let dir = portable_tmp_dir(app)?
        .join("imports")
        .join("packages")
        .join(format!("a-ctrl-package-{}", compact_timestamp_for_id()));
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn write_temp_import_asset(
    app: &AppHandle,
    file_name: Option<&str>,
    bytes: &[u8],
) -> io::Result<PathBuf> {
    let import_dir = portable_tmp_dir(app)?.join("imports");
    fs::create_dir_all(&import_dir)?;

    let safe_name = sanitize_file_name(file_name.unwrap_or("asset.bin"));
    let path = Path::new(&safe_name);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("asset");
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("");
    let timestamp = compact_timestamp_for_id();
    let file_name = if extension.is_empty() {
        format!("{stem}-{timestamp}")
    } else {
        format!("{stem}-{timestamp}.{extension}")
    };
    let target_path = import_dir.join(file_name);
    fs::write(&target_path, bytes)?;
    Ok(target_path)
}

fn emit_export_progress(
    app: &AppHandle,
    task_id: Option<&str>,
    kind: &str,
    phase: &str,
    percent: f64,
    current: usize,
    total: usize,
    output_path: &str,
) {
    let Some(task_id) = task_id else {
        return;
    };

    let payload = ExportProgressEvent {
        task_id: task_id.to_string(),
        kind: kind.to_string(),
        phase: phase.to_string(),
        percent,
        current,
        total,
        output_path: output_path.to_string(),
    };
    let _ = app.emit(EXPORT_PROGRESS_EVENT, payload);
}

fn persist_assets(
    item_dir: &Path,
    asset_dir_name: &str,
    assets: &[AssetAttachmentDto],
    import_temp_dir: &Path,
) -> io::Result<Vec<EntryAssetFile>> {
    let asset_dir = item_dir.join(asset_dir_name);
    fs::create_dir_all(&asset_dir)?;
    let mut retained_paths = HashSet::new();
    let mut persisted_assets = Vec::with_capacity(assets.len());
    let existing_asset_paths = existing_asset_paths_by_id(item_dir, asset_dir_name);

    for asset in assets {
        let fallback_remote_source = remote_asset_source(asset);
        let reusable_relative_path = existing_asset_paths.get(&asset.id).cloned();
        let existing_relative = asset
            .relative_path
            .clone()
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_default();
        let (relative_path, embedded_text, has_internal_path, fallback_external_source) =
            if let Some(data) = asset
                .embedded_data_base64
                .clone()
                .or_else(|| asset.embedded_base64.clone())
            {
                let filename = unique_asset_filename(&asset_dir, asset, &retained_paths);
                let bytes = BASE64_ENGINE.decode(data.as_bytes()).map_err(|error| {
                    io::Error::new(io::ErrorKind::InvalidData, error.to_string())
                })?;
                let target_path = asset_dir.join(&filename);
                fs::write(&target_path, bytes).map_err(|error| {
                    asset_path_error(asset, "write embedded asset", &target_path, error)
                })?;
                let relative = format!("{asset_dir_name}/{}", filename.replace('\\', "/"));
                retained_paths.insert(relative.clone());
                (relative, asset.embedded_text.clone(), true, None)
            } else if !existing_relative.is_empty() {
                let internal_path = item_dir.join(&existing_relative);
                if !internal_path.is_file() {
                    if let Some(relative) = reusable_relative_path.clone() {
                        retained_paths.insert(relative.clone());
                        (relative, asset.embedded_text.clone(), true, None)
                    } else if let Some(remote_source) = fallback_remote_source.clone() {
                        eprintln!(
                        "[persistence] internal asset file missing for {}; falling back to remote source: {}",
                        asset_error_label(asset),
                        internal_path.display()
                    );
                        (
                            String::new(),
                            asset.embedded_text.clone(),
                            false,
                            Some(remote_source),
                        )
                    } else {
                        return Err(asset_missing_path_error(
                            asset,
                            "internal asset file not found",
                            &internal_path,
                        ));
                    }
                } else {
                    retained_paths.insert(existing_relative.clone());
                    (existing_relative, asset.embedded_text.clone(), true, None)
                }
            } else if let Some(source_path) = local_asset_source_path(asset) {
                if !source_path.is_file() {
                    if let Some(relative) = reusable_relative_path.clone() {
                        retained_paths.insert(relative.clone());
                        (relative, asset.embedded_text.clone(), true, None)
                    } else if let Some(remote_source) = fallback_remote_source.clone() {
                        eprintln!(
                        "[persistence] asset source file missing for {}; falling back to remote source: {}",
                        asset_error_label(asset),
                        source_path.display()
                    );
                        (
                            String::new(),
                            asset.embedded_text.clone(),
                            false,
                            Some(remote_source),
                        )
                    } else {
                        return Err(asset_missing_path_error(
                            asset,
                            "asset source file not found",
                            &source_path,
                        ));
                    }
                } else {
                    let filename = unique_asset_filename(&asset_dir, asset, &retained_paths);
                    let target_path = asset_dir.join(&filename);
                    fs::copy(&source_path, &target_path).map_err(|error| {
                        asset_copy_error(asset, &source_path, &target_path, error)
                    })?;
                    let relative = format!("{asset_dir_name}/{}", filename.replace('\\', "/"));
                    retained_paths.insert(relative.clone());
                    if let Err(error) =
                        remove_temp_import_asset_if_owned(import_temp_dir, &source_path)
                    {
                        eprintln!(
                            "[persistence] failed to remove temporary imported asset at {}: {}",
                            source_path.display(),
                            error
                        );
                    }
                    (relative, asset.embedded_text.clone(), true, None)
                }
            } else if asset_requires_internal_storage(asset) {
                if let Some(relative) = reusable_relative_path.clone() {
                    retained_paths.insert(relative.clone());
                    (relative, asset.embedded_text.clone(), true, None)
                } else if let Some(remote_source) = fallback_remote_source.clone() {
                    eprintln!(
                    "[persistence] asset {} is marked internal but has no file; falling back to remote source",
                    asset_error_label(asset)
                );
                    (
                        String::new(),
                        asset.embedded_text.clone(),
                        false,
                        Some(remote_source),
                    )
                } else {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "asset {} is marked internal but has no persisted file or local source",
                            asset_error_label(asset)
                        ),
                    ));
                }
            } else {
                (String::new(), asset.embedded_text.clone(), false, None)
            };

        let stored_source = if has_internal_path {
            fallback_remote_source
                .clone()
                .unwrap_or_else(|| asset.source.clone())
        } else {
            fallback_external_source
                .clone()
                .unwrap_or_else(|| asset.source.clone())
        };
        let fell_back_to_external = fallback_external_source.is_some();

        persisted_assets.push(EntryAssetFile {
            id: asset.id.clone(),
            name: asset.name.clone(),
            kind: asset.kind.clone(),
            role: asset.role.clone(),
            source: stored_source,
            original_source: asset.original_source.clone().unwrap_or_default(),
            status: if has_internal_path {
                "imported".to_string()
            } else if fell_back_to_external {
                "expiring".to_string()
            } else {
                asset.status.clone()
            },
            path: relative_path,
            origin: asset.origin.clone().unwrap_or_else(|| {
                if fell_back_to_external {
                    "external".to_string()
                } else {
                    "imported".to_string()
                }
            }),
            storage: if has_internal_path {
                "internal".to_string()
            } else if fell_back_to_external {
                "external".to_string()
            } else {
                asset
                    .storage
                    .clone()
                    .unwrap_or_else(|| infer_storage(asset).to_string())
            },
            original_file_name: asset.original_file_name.clone().unwrap_or_default(),
            size_label: asset.size.clone().unwrap_or_default(),
            mime_type: asset.mime_type.clone(),
            size_bytes: asset.size_bytes,
            duration: asset.duration.clone(),
            resolution: asset.resolution.clone(),
            checksum: asset.checksum.clone(),
            embedded_text,
        });
    }

    prune_asset_dir(&asset_dir, &retained_paths, asset_dir_name)?;
    Ok(persisted_assets)
}

fn existing_asset_paths_by_id(item_dir: &Path, asset_dir_name: &str) -> HashMap<String, String> {
    let Ok(entry_file) = read_entry_file(item_dir) else {
        return HashMap::new();
    };

    let mut paths = HashMap::new();
    match asset_dir_name {
        "inputs" => collect_existing_asset_paths(item_dir, &entry_file.inputs, &mut paths),
        "outputs" => collect_existing_asset_paths(item_dir, &entry_file.outputs, &mut paths),
        "fields" => {
            collect_existing_field_asset_paths(item_dir, &entry_file.form_fields, &mut paths);
            collect_existing_field_asset_paths(item_dir, &entry_file.custom_fields, &mut paths);
        }
        _ => {}
    }
    paths
}

fn collect_existing_field_asset_paths(
    item_dir: &Path,
    fields: &[RecordFieldFile],
    paths: &mut HashMap<String, String>,
) {
    for field in fields {
        collect_existing_asset_paths(item_dir, &field.assets, paths);
        collect_existing_field_asset_paths(item_dir, &field.children, paths);
    }
}

fn collect_existing_asset_paths(
    item_dir: &Path,
    assets: &[EntryAssetFile],
    paths: &mut HashMap<String, String>,
) {
    for asset in assets {
        if asset.id.trim().is_empty() || asset.path.trim().is_empty() {
            continue;
        }

        if item_dir.join(&asset.path).is_file() {
            paths.insert(asset.id.clone(), asset.path.clone());
        }
    }
}

fn is_remote_url(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed.starts_with("http://") || trimmed.starts_with("https://")
}

fn remote_asset_source(asset: &AssetAttachmentDto) -> Option<String> {
    asset
        .original_source
        .as_deref()
        .filter(|value| is_remote_url(value))
        .map(|value| value.trim().to_string())
        .or_else(|| {
            if is_remote_url(&asset.source) {
                Some(asset.source.trim().to_string())
            } else {
                None
            }
        })
}

fn asset_requires_internal_storage(asset: &AssetAttachmentDto) -> bool {
    asset
        .storage
        .as_deref()
        .is_some_and(|value| value.eq_ignore_ascii_case("internal"))
}

fn asset_error_label(asset: &AssetAttachmentDto) -> String {
    if asset.name.trim().is_empty() {
        format!("'{}'", asset.id)
    } else {
        format!("'{}'", asset.name)
    }
}

fn asset_missing_path_error(asset: &AssetAttachmentDto, message: &str, path: &Path) -> io::Error {
    io::Error::new(
        io::ErrorKind::NotFound,
        format!(
            "{message} for {}: {}",
            asset_error_label(asset),
            path.display()
        ),
    )
}

fn asset_path_error(
    asset: &AssetAttachmentDto,
    action: &str,
    path: &Path,
    error: io::Error,
) -> io::Error {
    io::Error::new(
        error.kind(),
        format!(
            "failed to {action} for {} at {}: {}",
            asset_error_label(asset),
            path.display(),
            error
        ),
    )
}

fn asset_copy_error(
    asset: &AssetAttachmentDto,
    source_path: &Path,
    target_path: &Path,
    error: io::Error,
) -> io::Error {
    io::Error::new(
        error.kind(),
        format!(
            "failed to copy asset {} from {} to {}: {}",
            asset_error_label(asset),
            source_path.display(),
            target_path.display(),
            error
        ),
    )
}

fn local_asset_source_path(asset: &AssetAttachmentDto) -> Option<PathBuf> {
    absolute_path_from_local_source(&asset.source)
}

fn absolute_path_from_local_source(source: &str) -> Option<PathBuf> {
    let source = source.trim();
    if source.is_empty() || source.starts_with("http://") || source.starts_with("https://") {
        return None;
    }

    if source.starts_with("file://") {
        let mut raw_path = &source["file://".len()..];
        let localhost_len = "localhost".len();
        if raw_path.len() >= localhost_len
            && raw_path[..localhost_len].eq_ignore_ascii_case("localhost")
        {
            raw_path = &raw_path[localhost_len..];
        }

        let mut decoded = percent_decode_lossy(raw_path);
        if cfg!(windows) && decoded.starts_with('/') && decoded.as_bytes().get(2) == Some(&b':') {
            decoded.remove(0);
        }

        let path = PathBuf::from(decoded);
        return path.is_absolute().then_some(path);
    }

    let path = PathBuf::from(source);
    path.is_absolute().then_some(path)
}

fn remove_temp_import_asset_if_owned(import_dir: &Path, source_path: &Path) -> io::Result<bool> {
    let import_dir = match import_dir.canonicalize() {
        Ok(path) => path,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error),
    };
    let source_path = match source_path.canonicalize() {
        Ok(path) => path,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error),
    };

    if source_path.is_file() && source_path.starts_with(import_dir) {
        fs::remove_file(source_path)?;
        return Ok(true);
    }

    Ok(false)
}

fn percent_decode_lossy(value: &str) -> String {
    let bytes = value.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;

    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            if let (Some(high), Some(low)) = (
                from_hex_byte(bytes[index + 1]),
                from_hex_byte(bytes[index + 2]),
            ) {
                decoded.push((high << 4) | low);
                index += 3;
                continue;
            }
        }

        decoded.push(bytes[index]);
        index += 1;
    }

    String::from_utf8_lossy(&decoded).into_owned()
}

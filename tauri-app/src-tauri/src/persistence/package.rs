struct PackageExportItem {
    entry_file: EntryFile,
    item_dir: PathBuf,
}

struct ResolvedPackageExportTarget {
    scope: &'static str,
    target_id: String,
}

fn normalize_export_package_scope(scope: Option<&str>) -> io::Result<&'static str> {
    match scope.unwrap_or("item").trim() {
        "" | "item" => Ok("item"),
        "collection" => Ok("collection"),
        "folder" => Ok("folder"),
        "bundle" => Ok("bundle"),
        _ => Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "unsupported export package scope",
        )),
    }
}

fn read_package_export_item(items_dir: &Path, item_id: &str) -> io::Result<PackageExportItem> {
    if !is_safe_package_item_id(item_id) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "invalid item id",
        ));
    }

    let item_dir = items_dir.join(item_id);
    if !item_dir.exists() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "record folder not found",
        ));
    }

    let entry_file = read_entry_file(&item_dir)?;
    Ok(PackageExportItem {
        entry_file,
        item_dir,
    })
}

fn read_all_package_export_items(
    context: &PersistenceContext,
) -> io::Result<Vec<PackageExportItem>> {
    let items_dir = context.workspace_dir.join("items");
    let mut items = Vec::new();

    for entry in fs::read_dir(&items_dir)? {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            continue;
        }

        let Some(item_id) = entry.file_name().to_str().map(str::to_string) else {
            continue;
        };
        if !is_safe_package_item_id(&item_id) {
            continue;
        }

        items.push(read_package_export_item(&items_dir, &item_id)?);
    }

    items.sort_by(|left, right| left.entry_file.item_id.cmp(&right.entry_file.item_id));
    Ok(items)
}

fn collect_folder_subtree_ids(
    folders: &[FolderNodeFile],
    root_folder_id: &str,
) -> io::Result<HashSet<String>> {
    if !folders.iter().any(|folder| folder.id == root_folder_id) {
        return Err(io::Error::new(io::ErrorKind::NotFound, "folder not found"));
    }

    let mut ids = HashSet::new();
    let mut stack = vec![root_folder_id.to_string()];
    while let Some(folder_id) = stack.pop() {
        if !ids.insert(folder_id.clone()) {
            continue;
        }

        for folder in folders
            .iter()
            .filter(|folder| folder.parent_id == folder_id)
        {
            stack.push(folder.id.clone());
        }
    }

    Ok(ids)
}

fn resolve_export_package_items(
    context: &PersistenceContext,
    workspace_file: &WorkspaceFile,
    scope: &str,
    target_id: &str,
) -> io::Result<Vec<PackageExportItem>> {
    let items_dir = context.workspace_dir.join("items");
    let items = if scope == "item" {
        vec![read_package_export_item(&items_dir, target_id)?]
    } else {
        read_all_package_export_items(context)?
    };

    let mut filtered = if scope == "collection" {
        if !workspace_file
            .collections
            .iter()
            .any(|collection| collection.id == target_id)
        {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                "collection not found",
            ));
        }

        items
            .into_iter()
            .filter(|item| {
                item.entry_file.collection_id == target_id
                    || item.entry_file.session_id == target_id
            })
            .collect::<Vec<_>>()
    } else if scope == "folder" {
        let folder_ids = collect_folder_subtree_ids(&workspace_file.folders, target_id)?;
        let project_ids = workspace_file
            .folders
            .iter()
            .filter(|folder| folder_ids.contains(&folder.id))
            .flat_map(|folder| folder.linked_project_ids.iter().cloned())
            .collect::<HashSet<_>>();

        items
            .into_iter()
            .filter(|item| {
                folder_ids.contains(&item.entry_file.folder_id)
                    || project_ids.contains(&item.entry_file.project_id)
            })
            .collect::<Vec<_>>()
    } else {
        items
    };

    filtered.sort_by(|left, right| {
        left.entry_file
            .order
            .unwrap_or(i64::MAX)
            .cmp(&right.entry_file.order.unwrap_or(i64::MAX))
            .then_with(|| left.entry_file.item_id.cmp(&right.entry_file.item_id))
    });

    if filtered.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "record folder not found",
        ));
    }

    Ok(filtered)
}

fn resolve_export_package_targets(
    scope: &str,
    target_id: &str,
    package_targets: Option<&[PackageExportTargetDto]>,
) -> io::Result<Vec<ResolvedPackageExportTarget>> {
    if scope != "bundle" {
        return Ok(vec![ResolvedPackageExportTarget {
            scope: normalize_export_package_scope(Some(scope))?,
            target_id: target_id.to_string(),
        }]);
    }

    let targets = package_targets.ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            "bundle export requires package targets",
        )
    })?;
    let mut resolved = Vec::new();
    let mut seen = HashSet::new();

    for target in targets {
        let target_scope = normalize_export_package_scope(Some(target.scope.trim()))?;
        if target_scope == "bundle" {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "nested bundle export target is not supported",
            ));
        }

        let target_id = target.target_id.trim();
        if target_id.is_empty() {
            continue;
        }

        let key = format!("{target_scope}:{target_id}");
        if !seen.insert(key) {
            continue;
        }

        resolved.push(ResolvedPackageExportTarget {
            scope: target_scope,
            target_id: target_id.to_string(),
        });
    }

    if resolved.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "bundle export requires package targets",
        ));
    }

    Ok(resolved)
}

fn resolve_export_package_items_for_targets(
    context: &PersistenceContext,
    workspace_file: &WorkspaceFile,
    targets: &[ResolvedPackageExportTarget],
) -> io::Result<Vec<PackageExportItem>> {
    let mut items = Vec::new();
    let mut seen = HashSet::new();

    for target in targets {
        for item in
            resolve_export_package_items(context, workspace_file, target.scope, &target.target_id)?
        {
            if seen.insert(item.entry_file.item_id.clone()) {
                items.push(item);
            }
        }
    }

    items.sort_by(|left, right| {
        left.entry_file
            .order
            .unwrap_or(i64::MAX)
            .cmp(&right.entry_file.order.unwrap_or(i64::MAX))
            .then_with(|| left.entry_file.item_id.cmp(&right.entry_file.item_id))
    });

    if items.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "record folder not found",
        ));
    }

    Ok(items)
}

fn export_record_package_to_path(
    app: &AppHandle,
    context: &PersistenceContext,
    record_id: &str,
    scope: Option<&str>,
    root_id: Option<&str>,
    package_targets: Option<&[PackageExportTargetDto]>,
    output_path: &str,
    task_id: Option<&str>,
) -> io::Result<RecordPackageExportResultDto> {
    if record_id.is_empty() || output_path.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "record_id and output_path are required",
        ));
    }

    let export_scope = normalize_export_package_scope(scope)?;
    let target_id = root_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(record_id);
    let workspace_file = read_workspace_file(context)?;
    let export_targets = resolve_export_package_targets(export_scope, target_id, package_targets)?;
    let export_items =
        resolve_export_package_items_for_targets(context, &workspace_file, &export_targets)?;
    let temp_suffix = sanitize_file_name(&format!("package-{export_scope}-{target_id}"));
    let export_root = create_temp_export_dir(context, &temp_suffix)?;
    let export_result = (|| {
        let output_path_buf = PathBuf::from(output_path);
        let output_path_string = output_path_buf.to_string_lossy().into_owned();
        let item_file_total = export_items
            .iter()
            .map(|item| count_files_recursive(&item.item_dir))
            .try_fold(0usize, |total, count| count.map(|value| total + value))?;
        emit_export_progress(
            app,
            task_id,
            "package",
            "prepare",
            0.0,
            0,
            item_file_total,
            &output_path_string,
        );

        let mut copied_files = 0usize;
        for item in &export_items {
            let export_item_dir = export_root.join("items").join(&item.entry_file.item_id);
            copy_dir_recursive_with_progress(
                &item.item_dir,
                &export_item_dir,
                item_file_total,
                &mut copied_files,
                &mut |current, total| {
                    let percent = scale_progress(current, total, 5.0, 55.0);
                    emit_export_progress(
                        app,
                        task_id,
                        "package",
                        "copy",
                        percent,
                        current,
                        total,
                        &output_path_string,
                    );
                },
            )?;
        }

        let entries = export_items
            .iter()
            .map(|item| item.entry_file.clone())
            .collect::<Vec<_>>();
        let manifest = build_export_manifest_for_scope(
            &workspace_file,
            export_scope,
            target_id,
            &export_targets,
            &entries,
        );
        write_toml_file(&export_root.join("manifest.toml"), &manifest)?;
        emit_export_progress(
            app,
            task_id,
            "package",
            "manifest",
            60.0,
            1,
            1,
            &output_path_string,
        );

        if let Some(parent) = output_path_buf.parent() {
            fs::create_dir_all(parent)?;
        }
        let zip_file_total = count_files_recursive(&export_root)?;
        zip_directory_to_file_with_progress(
            &export_root,
            &output_path_buf,
            zip_file_total,
            &mut |current, total| {
                let percent = scale_progress(current, total, 60.0, 100.0);
                emit_export_progress(
                    app,
                    task_id,
                    "package",
                    "zip",
                    percent,
                    current,
                    total,
                    &output_path_string,
                );
            },
        )?;
        emit_export_progress(
            app,
            task_id,
            "package",
            "finished",
            100.0,
            zip_file_total,
            zip_file_total,
            &output_path_string,
        );

        Ok(RecordPackageExportResultDto {
            output_path: output_path_string,
        })
    })();

    let _ = fs::remove_dir_all(&export_root);
    export_result
}

fn export_record_media_to_dir(
    app: &AppHandle,
    context: &PersistenceContext,
    record_id: &str,
    media_scope: &str,
    output_dir: &str,
    task_id: Option<&str>,
) -> io::Result<RecordMediaExportResultDto> {
    if record_id.is_empty() || output_dir.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "record_id and output_dir are required",
        ));
    }

    let item_dir = workspace_item_dir(context, record_id)?;
    if !item_dir.exists() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "record folder not found",
        ));
    }

    let output_dir = PathBuf::from(output_dir);
    fs::create_dir_all(&output_dir)?;
    let output_path_string = output_dir.to_string_lossy().into_owned();
    let total_files = match media_scope {
        "outputs" => count_files_recursive(&item_dir.join("outputs"))?,
        "inputs" => count_files_recursive(&item_dir.join("inputs"))?,
        "all" => {
            count_files_recursive(&item_dir.join("inputs"))?
                + count_files_recursive(&item_dir.join("outputs"))?
        }
        _ => 0,
    };
    emit_export_progress(
        app,
        task_id,
        "media",
        "prepare",
        0.0,
        0,
        total_files,
        &output_path_string,
    );

    let mut copied_files = 0usize;
    let exported_file_count = match media_scope {
        "outputs" => copy_dir_contents_with_progress(
            &item_dir.join("outputs"),
            &output_dir,
            total_files,
            &mut copied_files,
            &mut |current, total| {
                let percent = scale_progress(current, total, 0.0, 100.0);
                emit_export_progress(
                    app,
                    task_id,
                    "media",
                    "copy",
                    percent,
                    current,
                    total,
                    &output_path_string,
                );
            },
        )?,
        "inputs" => copy_dir_contents_with_progress(
            &item_dir.join("inputs"),
            &output_dir,
            total_files,
            &mut copied_files,
            &mut |current, total| {
                let percent = scale_progress(current, total, 0.0, 100.0);
                emit_export_progress(
                    app,
                    task_id,
                    "media",
                    "copy",
                    percent,
                    current,
                    total,
                    &output_path_string,
                );
            },
        )?,
        "all" => {
            let inputs_count = copy_dir_contents_with_progress(
                &item_dir.join("inputs"),
                &output_dir.join("inputs"),
                total_files,
                &mut copied_files,
                &mut |current, total| {
                    let percent = scale_progress(current, total, 0.0, 100.0);
                    emit_export_progress(
                        app,
                        task_id,
                        "media",
                        "copy",
                        percent,
                        current,
                        total,
                        &output_path_string,
                    );
                },
            )?;
            let outputs_count = copy_dir_contents_with_progress(
                &item_dir.join("outputs"),
                &output_dir.join("outputs"),
                total_files,
                &mut copied_files,
                &mut |current, total| {
                    let percent = scale_progress(current, total, 0.0, 100.0);
                    emit_export_progress(
                        app,
                        task_id,
                        "media",
                        "copy",
                        percent,
                        current,
                        total,
                        &output_path_string,
                    );
                },
            )?;
            inputs_count + outputs_count
        }
        _ => {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "unsupported media export scope",
            ));
        }
    };
    emit_export_progress(
        app,
        task_id,
        "media",
        "finished",
        100.0,
        exported_file_count,
        total_files,
        &output_path_string,
    );

    Ok(RecordMediaExportResultDto {
        output_path: output_path_string,
        exported_file_count,
    })
}

fn import_actrl_package_from_path(
    app: &AppHandle,
    package_path: &str,
) -> io::Result<ActrlPackageImportResultDto> {
    if package_path.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "package path is required",
        ));
    }

    let package_path = PathBuf::from(package_path);
    if !package_path.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            "package file not found",
        ));
    }

    let import_root = create_temp_package_import_dir(app)?;
    let import_result = (|| {
        extract_zip_to_dir(&package_path, &import_root)?;

        let manifest = read_export_manifest(&import_root)?;
        if manifest.schema_version != SCHEMA_VERSION {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "unsupported package schema version",
            ));
        }

        let scope = manifest.scope.trim();
        if !matches!(scope, "item" | "collection" | "folder" | "bundle") {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "unsupported package scope",
            ));
        }

        let item_ids = package_manifest_item_ids(&manifest, &import_root)?;
        let mut drafts = Vec::new();
        for item_id in item_ids {
            let item_dir = import_root.join("items").join(&item_id);
            let entry_file = read_entry_file(&item_dir)?;
            if entry_file.schema_version != SCHEMA_VERSION {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "unsupported item schema version",
                ));
            }

            if entry_file.item_id.trim() != item_id {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "package item does not match manifest",
                ));
            }

            drafts.push(entry_file_to_import_draft(entry_file, &item_dir)?);
        }

        let Some(first_draft) = drafts.first().cloned() else {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package contains no importable items",
            ));
        };

        Ok(ActrlPackageImportResultDto {
            draft: first_draft,
            drafts,
            scope: scope.to_string(),
            root_item_id: manifest.root_item_id,
            root_folder_id: manifest.root_folder_id,
            root_collection_id: manifest.root_collection_id,
            folders: manifest
                .folders
                .into_iter()
                .map(folder_file_to_dto)
                .collect(),
            project_buckets: manifest
                .project_buckets
                .into_iter()
                .map(project_file_to_dto)
                .collect(),
            collections: manifest
                .collections
                .into_iter()
                .map(session_file_to_dto)
                .collect(),
        })
    })();

    if import_result.is_err() {
        let _ = fs::remove_dir_all(&import_root);
    }

    import_result
}

fn package_manifest_item_ids(
    manifest: &ExportManifestFile,
    package_root: &Path,
) -> io::Result<Vec<String>> {
    let mut item_ids = if manifest.items.is_empty() {
        manifest
            .item_ids
            .iter()
            .map(|item_id| item_id.trim().to_string())
            .filter(|item_id| !item_id.is_empty())
            .collect::<Vec<_>>()
    } else {
        manifest
            .items
            .iter()
            .map(|item| item.item_id.trim().to_string())
            .filter(|item_id| !item_id.is_empty())
            .collect::<Vec<_>>()
    };

    if item_ids.is_empty() && !manifest.root_item_id.trim().is_empty() {
        item_ids.push(manifest.root_item_id.trim().to_string());
    }

    if item_ids.is_empty() && matches!(manifest.scope.trim(), "collection" | "folder" | "bundle") {
        let items_dir = package_root.join("items");
        if items_dir.is_dir() {
            for entry in fs::read_dir(items_dir)? {
                let entry = entry?;
                if !entry.file_type()?.is_dir() {
                    continue;
                }

                if let Some(item_id) = entry.file_name().to_str() {
                    item_ids.push(item_id.to_string());
                }
            }
        }
    }

    let mut seen = HashSet::new();
    item_ids.retain(|item_id| seen.insert(item_id.clone()));

    if item_ids.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "package manifest is missing items",
        ));
    }

    for item_id in &item_ids {
        if !is_safe_package_item_id(item_id) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package manifest contains an invalid item",
            ));
        }

        if !package_root.join("items").join(item_id).is_dir() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "package item is missing",
            ));
        }
    }

    Ok(item_ids)
}

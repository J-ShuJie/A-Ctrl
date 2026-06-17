fn load_snapshot_from_disk(
    context: &PersistenceContext,
) -> io::Result<Option<WorkspaceSnapshotDto>> {
    let workspace_file_path = context.workspace_dir.join(WORKSPACE_FILE_NAME);
    if !workspace_file_path.exists() {
        if context.workspace_dir.join("items").is_dir() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                format!(
                    "{} is missing while the items directory exists",
                    WORKSPACE_FILE_NAME
                ),
            ));
        }
        return Ok(None);
    }

    let content = fs::read_to_string(&workspace_file_path)?;
    let workspace_file = toml::from_str::<WorkspaceFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;
    let manifest_record_ids = workspace_file
        .record_ids
        .as_ref()
        .map(|record_ids| record_ids.iter().cloned().collect::<HashSet<_>>());
    let items_dir = context.workspace_dir.join("items");
    let mut records = Vec::new();

    if items_dir.exists() {
        for entry_result in fs::read_dir(&items_dir)? {
            let entry = match entry_result {
                Ok(entry) => entry,
                Err(error) => {
                    eprintln!(
                        "[persistence] skipping unreadable item directory entry in {}: {}",
                        items_dir.display(),
                        error
                    );
                    continue;
                }
            };

            let file_type = match entry.file_type() {
                Ok(file_type) => file_type,
                Err(error) => {
                    eprintln!(
                        "[persistence] skipping item with unreadable file type at {}: {}",
                        entry.path().display(),
                        error
                    );
                    continue;
                }
            };
            if !file_type.is_dir() {
                continue;
            }

            let directory_item_id = entry.file_name().to_string_lossy().into_owned();
            if manifest_record_ids
                .as_ref()
                .is_some_and(|record_ids| !record_ids.contains(&directory_item_id))
            {
                continue;
            }

            let entry_file_path = entry.path().join("entry.toml");
            if !entry_file_path.exists() {
                continue;
            }

            let entry_content = match fs::read_to_string(&entry_file_path) {
                Ok(content) => content,
                Err(error) => {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "failed to read item entry at {}: {}",
                            entry_file_path.display(),
                            error
                        ),
                    ));
                }
            };
            let entry_file = match toml::from_str::<EntryFile>(&entry_content) {
                Ok(entry_file) => entry_file,
                Err(error) => {
                    return Err(io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "failed to parse item entry at {}: {}",
                            entry_file_path.display(),
                            error
                        ),
                    ));
                }
            };
            if manifest_record_ids
                .as_ref()
                .is_some_and(|record_ids| !record_ids.contains(&entry_file.item_id))
            {
                continue;
            }
            records.push(entry_file_to_dto(entry_file));
        }
    }

    records.sort_by(|left, right| {
        right
            .created_at
            .cmp(&left.created_at)
            .then_with(|| right.id.cmp(&left.id))
    });
    normalize_record_orders(&mut records);

    let mut folders = workspace_file
        .folders
        .into_iter()
        .map(folder_file_to_dto)
        .collect::<Vec<_>>();
    normalize_folder_orders(&mut folders);
    let mut sessions = workspace_file
        .collections
        .into_iter()
        .map(session_file_to_dto)
        .collect::<Vec<_>>();
    normalize_session_orders(&mut sessions);

    Ok(Some(WorkspaceSnapshotDto {
        generated_at: workspace_file.updated_at.clone(),
        stats: workspace_file.stats,
        folders,
        projects: workspace_file
            .project_buckets
            .into_iter()
            .map(project_file_to_dto)
            .collect(),
        sessions,
        records,
        presets: workspace_file.presets,
    }))
}

fn save_snapshot_to_disk(
    context: &PersistenceContext,
    snapshot: &WorkspaceSnapshotDto,
) -> io::Result<()> {
    fs::create_dir_all(&context.workspace_dir)?;
    let items_dir = context.workspace_dir.join("items");
    fs::create_dir_all(&items_dir)?;

    let now = now_rfc3339();
    let mut folders = snapshot.folders.clone();
    normalize_folder_orders(&mut folders);
    let mut sessions = snapshot.sessions.clone();
    normalize_session_orders(&mut sessions);
    let mut records = snapshot.records.clone();
    normalize_record_orders(&mut records);
    for record in &records {
        if !is_safe_workspace_item_id(&record.id) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "record id contains unsafe path characters",
            ));
        }
    }

    let workspace_file = WorkspaceFile {
        schema_version: SCHEMA_VERSION,
        workspace_id: "workspace-default".to_string(),
        name: DEFAULT_WORKSPACE_NAME.to_string(),
        created_at: normalize_timestamp(&snapshot.generated_at),
        updated_at: now.clone(),
        stats: snapshot.stats.clone(),
        folders: folders.iter().cloned().map(folder_dto_to_file).collect(),
        project_buckets: snapshot
            .projects
            .iter()
            .cloned()
            .map(project_dto_to_file)
            .collect(),
        collections: sessions.iter().cloned().map(session_dto_to_file).collect(),
        record_ids: Some(records.iter().map(|record| record.id.clone()).collect()),
        presets: snapshot.presets.clone(),
    };

    let folder_paths = build_folder_path_map(&folders);
    let project_folders = build_project_folder_map(&folders);
    let session_map = sessions
        .iter()
        .map(|session| (session.id.as_str(), session))
        .collect::<HashMap<_, _>>();
    let mut retained_item_ids = HashSet::new();
    let import_temp_dir = context.data_dir.join(PORTABLE_TMP_FOLDER).join("imports");

    for record in &records {
        retained_item_ids.insert(record.id.clone());
        let session = session_map.get(record.session_id.as_str());
        let project_id = session
            .map(|item| item.project_id.clone())
            .unwrap_or_default();
        let folder_id = project_folders
            .get(project_id.as_str())
            .cloned()
            .unwrap_or_default();
        let folder_path_snapshot = folder_paths
            .get(folder_id.as_str())
            .cloned()
            .unwrap_or_default();
        let item_dir = workspace_item_dir(context, &record.id)?;
        fs::create_dir_all(&item_dir)?;

        let inputs = persist_assets(&item_dir, "inputs", &record.inputs, &import_temp_dir)?;
        let outputs = persist_assets(&item_dir, "outputs", &record.outputs, &import_temp_dir)?;
        let form_fields = persist_record_fields(&item_dir, &record.form_fields, &import_temp_dir)?;
        let custom_fields =
            persist_record_fields(&item_dir, &record.extra_fields, &import_temp_dir)?;
        let entry_file = dto_to_entry_file(
            record,
            session,
            project_id,
            folder_id,
            folder_path_snapshot,
            now.clone(),
            inputs,
            outputs,
            form_fields,
            custom_fields,
        );
        write_toml_file(&item_dir.join("entry.toml"), &entry_file)?;
    }

    write_toml_file(
        &context.workspace_dir.join(WORKSPACE_FILE_NAME),
        &workspace_file,
    )?;
    prune_stale_item_dirs(&items_dir, &retained_item_ids)?;
    Ok(())
}

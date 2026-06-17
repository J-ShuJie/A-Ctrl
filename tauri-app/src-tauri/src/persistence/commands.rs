#[tauri::command]
pub fn load_workspace_snapshot(
    app: AppHandle,
    state: State<PersistenceState>,
) -> Result<WorkspacePersistencePayload, String> {
    #[cfg(debug_assertions)]
    let started_at = Instant::now();
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    #[cfg(debug_assertions)]
    eprintln!(
        "[startup] load workspace lock wait: {:.1}ms",
        started_at.elapsed().as_secs_f64() * 1000.0
    );
    #[cfg(debug_assertions)]
    let command_started_at = Instant::now();
    let context = PersistenceContext::resolve(&app).map_err(to_string_error)?;
    let view_settings = read_settings(&context.settings_path)
        .map_err(to_string_error)?
        .map(|settings| view_settings_file_to_dto(settings.view_settings))
        .unwrap_or_default();
    let snapshot = load_snapshot_from_disk(&context).map_err(to_string_error)?;
    write_settings(&context, &view_settings).map_err(to_string_error)?;
    #[cfg(debug_assertions)]
    eprintln!(
        "[startup] load_workspace_snapshot total: {:.1}ms",
        command_started_at.elapsed().as_secs_f64() * 1000.0
    );

    Ok(WorkspacePersistencePayload {
        snapshot,
        view_settings,
        workspace_path: context.workspace_dir.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn save_workspace_snapshot(
    app: AppHandle,
    state: State<PersistenceState>,
    snapshot: WorkspaceSnapshotDto,
    view_settings: WorkspaceViewSettingsDto,
) -> Result<WorkspacePersistencePayload, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let context = PersistenceContext::resolve(&app).map_err(to_string_error)?;

    save_snapshot_to_disk(&context, &snapshot).map_err(to_string_error)?;
    let canonical = load_snapshot_from_disk(&context).map_err(to_string_error)?;
    let view_settings = normalize_view_settings(view_settings);
    write_settings(&context, &view_settings).map_err(to_string_error)?;

    Ok(WorkspacePersistencePayload {
        snapshot: canonical,
        view_settings,
        workspace_path: context.workspace_dir.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn open_record_item_folder(
    app: AppHandle,
    state: State<PersistenceState>,
    record_id: String,
) -> Result<String, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let context = PersistenceContext::resolve(&app).map_err(to_string_error)?;
    let item_dir = workspace_item_dir(&context, &record_id).map_err(|error| error.to_string())?;
    if !item_dir.exists() {
        return Err("record folder not found".to_string());
    }

    let path = item_dir.to_string_lossy().into_owned();
    app.opener()
        .open_path(path.clone(), None::<&str>)
        .map_err(|error| error.to_string())?;
    Ok(path)
}

#[tauri::command]
pub fn ensure_default_export_dir(
    app: AppHandle,
    state: State<PersistenceState>,
) -> Result<DefaultExportDirResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let export_dir = default_export_dir(&app).map_err(to_string_error)?;
    fs::create_dir_all(&export_dir).map_err(to_string_error)?;

    Ok(DefaultExportDirResultDto {
        path: export_dir.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub fn check_export_directory_exists(path: String) -> Result<bool, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Ok(false);
    }

    Ok(Path::new(trimmed).is_dir())
}

#[tauri::command]
pub fn prepare_unique_export_directory(
    state: State<PersistenceState>,
    base_dir: String,
    directory_name: String,
) -> Result<DefaultExportDirResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let base_dir = base_dir.trim();
    if base_dir.is_empty() {
        return Err("base_dir is required".to_string());
    }

    let parent_dir = PathBuf::from(base_dir);
    fs::create_dir_all(&parent_dir).map_err(to_string_error)?;
    let requested_name = directory_name.trim();
    let safe_name = sanitize_file_name(if requested_name.is_empty() {
        "export"
    } else {
        requested_name
    });

    for index in 1..10_000 {
        let candidate_name = if index == 1 {
            safe_name.clone()
        } else {
            format!("{safe_name} ({index})")
        };
        let candidate = parent_dir.join(candidate_name);
        if candidate.exists() {
            continue;
        }

        fs::create_dir(&candidate).map_err(to_string_error)?;
        return Ok(DefaultExportDirResultDto {
            path: candidate.to_string_lossy().into_owned(),
        });
    }

    Err("failed to create a unique export directory".to_string())
}

#[tauri::command]
pub async fn import_remote_asset(
    app: AppHandle,
    source: String,
    task_id: Option<String>,
) -> Result<RemoteAssetImportResultDto, String> {
    tauri::async_runtime::spawn_blocking(move || import_remote_asset_blocking(app, source, task_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn discard_temp_import_asset(app: AppHandle, local_path: String) -> Result<(), String> {
    let Some(source_path) = absolute_path_from_local_source(&local_path) else {
        return Ok(());
    };
    let import_dir = portable_tmp_dir(&app)
        .map_err(to_string_error)?
        .join("imports");
    remove_temp_import_asset_if_owned(&import_dir, &source_path)
        .map(|_| ())
        .map_err(to_string_error)
}

fn import_remote_asset_blocking(
    app: AppHandle,
    source: String,
    task_id: Option<String>,
) -> Result<RemoteAssetImportResultDto, String> {
    let source = source.trim().to_string();
    if !source.starts_with("http://") && !source.starts_with("https://") {
        return Err("source must be an http or https URL".to_string());
    }

    emit_import_asset_progress(&app, task_id.as_deref(), &source, "requesting", 0.0, 0, 0);

    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(90))
        .user_agent("A-Ctrl/0.1")
        .build()
        .map_err(|error| error.to_string())?;

    let mut response = client
        .get(&source)
        .send()
        .map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("request failed with status {}", response.status()));
    }

    let content_length = response.content_length().unwrap_or(0);
    emit_import_asset_progress(
        &app,
        task_id.as_deref(),
        &source,
        "downloading",
        5.0,
        0,
        content_length,
    );

    let header_file_name = response
        .headers()
        .get(reqwest::header::CONTENT_DISPOSITION)
        .and_then(|value| value.to_str().ok())
        .and_then(parse_content_disposition_filename);
    let header_mime_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .and_then(normalize_content_type);

    let bytes = read_response_bytes(
        &app,
        task_id.as_deref(),
        &source,
        content_length,
        &mut response,
    )
    .map_err(to_string_error)?;
    let size_bytes = bytes.len() as u64;

    emit_import_asset_progress(
        &app,
        task_id.as_deref(),
        &source,
        "processing",
        90.0,
        size_bytes,
        size_bytes,
    );

    let mime_type = header_mime_type.or_else(|| infer_mime_type(&bytes));
    let resolution = detect_image_resolution(&bytes);
    let file_name = header_file_name.or_else(|| infer_file_name_from_source(&source));
    let local_path = write_temp_import_asset(&app, file_name.as_deref(), &bytes)
        .map_err(to_string_error)?
        .to_string_lossy()
        .into_owned();

    emit_import_asset_progress(
        &app,
        task_id.as_deref(),
        &source,
        "completed",
        100.0,
        size_bytes,
        size_bytes,
    );

    Ok(RemoteAssetImportResultDto {
        source,
        base64_data: String::new(),
        mime_type,
        size_bytes: Some(size_bytes),
        file_name,
        resolution,
        local_path: Some(local_path),
    })
}

#[tauri::command]
pub async fn fetch_fal_share_import(source: String) -> Result<FalShareImportDto, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_fal_share_import_blocking(source))
        .await
        .map_err(|error| error.to_string())?
}

fn fetch_fal_share_import_blocking(source: String) -> Result<FalShareImportDto, String> {
    let url = validate_fal_share_url(&source).map_err(to_string_error)?;
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(90))
        .user_agent("A-Ctrl/0.1")
        .build()
        .map_err(|error| error.to_string())?;

    let response = client
        .get(url.as_str())
        .send()
        .map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("request failed with status {}", response.status()));
    }

    let html = response.text().map_err(|error| error.to_string())?;
    parse_fal_share_html(&html, &url).map_err(to_string_error)
}

#[tauri::command]
pub fn export_record_package(
    app: AppHandle,
    state: State<PersistenceState>,
    record_id: String,
    scope: Option<String>,
    root_id: Option<String>,
    package_targets: Option<Vec<PackageExportTargetDto>>,
    output_path: String,
    task_id: Option<String>,
) -> Result<RecordPackageExportResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let context = PersistenceContext::resolve(&app).map_err(to_string_error)?;
    export_record_package_to_path(
        &app,
        &context,
        &record_id,
        scope.as_deref(),
        root_id.as_deref(),
        package_targets.as_deref(),
        output_path.trim(),
        task_id.as_deref(),
    )
    .map_err(to_string_error)
}

#[tauri::command]
pub fn export_record_media(
    app: AppHandle,
    state: State<PersistenceState>,
    record_id: String,
    media_scope: String,
    output_dir: String,
    task_id: Option<String>,
) -> Result<RecordMediaExportResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let context = PersistenceContext::resolve(&app).map_err(to_string_error)?;
    export_record_media_to_dir(
        &app,
        &context,
        &record_id,
        media_scope.trim(),
        output_dir.trim(),
        task_id.as_deref(),
    )
    .map_err(to_string_error)
}

#[tauri::command]
pub fn export_detail_word_document(
    state: State<PersistenceState>,
    document: DetailWordExportDocumentDto,
    output_path: String,
) -> Result<DetailWordExportResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    export_detail_word_document_to_path(document, output_path.trim()).map_err(to_string_error)
}

#[tauri::command]
pub fn import_actrl_package(
    app: AppHandle,
    package_path: String,
) -> Result<ActrlPackageImportResultDto, String> {
    import_actrl_package_from_path(&app, package_path.trim()).map_err(to_string_error)
}

#[tauri::command]
pub fn import_ui_pack(
    app: AppHandle,
    state: State<PersistenceState>,
    package_path: String,
) -> Result<UiPackInstallResultDto, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let data_dir = portable_data_dir(&app).map_err(to_string_error)?;
    import_ui_pack_from_path(&data_dir, package_path.trim()).map_err(to_string_error)
}

#[tauri::command]
pub fn list_ui_packs(
    app: AppHandle,
    state: State<PersistenceState>,
) -> Result<Vec<InstalledUiPackSummaryDto>, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let data_dir = portable_data_dir(&app).map_err(to_string_error)?;
    list_ui_packs_from_data_dir(&data_dir).map_err(to_string_error)
}

#[tauri::command]
pub fn remove_ui_pack(
    app: AppHandle,
    state: State<PersistenceState>,
    pack_id: String,
) -> Result<(), String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "failed to lock persistence state".to_string())?;
    let data_dir = portable_data_dir(&app).map_err(to_string_error)?;
    remove_ui_pack_from_data_dir(&data_dir, pack_id.trim()).map_err(to_string_error)
}

#[tauri::command]
pub fn read_ui_pack_file(
    app: AppHandle,
    pack_id: String,
    relative_path: String,
) -> Result<UiPackFileDto, String> {
    let data_dir = portable_data_dir(&app).map_err(to_string_error)?;
    read_ui_pack_file_from_data_dir(&data_dir, pack_id.trim(), relative_path.trim())
        .map_err(to_string_error)
}

#[tauri::command]
pub fn get_ui_pack_asset_url(
    app: AppHandle,
    pack_id: String,
    relative_path: String,
) -> Result<UiPackAssetUrlDto, String> {
    let data_dir = portable_data_dir(&app).map_err(to_string_error)?;
    let path =
        ui_pack_asset_path_from_data_dir(&data_dir, pack_id.trim(), relative_path.trim())
            .map_err(to_string_error)?;
    app.asset_protocol_scope()
        .allow_file(&path)
        .map_err(|error| error.to_string())?;
    Ok(UiPackAssetUrlDto {
        url: asset_protocol_url_for_path(&path),
    })
}

#[tauri::command]
pub fn read_import_json_file(path: String) -> Result<ImportJsonFileResultDto, String> {
    read_import_json_file_from_path(path.trim())
}

#[tauri::command]
pub fn read_import_text_file(path: String) -> Result<ImportTextFileResultDto, String> {
    read_import_text_file_from_path(path.trim())
}

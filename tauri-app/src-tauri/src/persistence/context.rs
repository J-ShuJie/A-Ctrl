impl PersistenceContext {
    fn resolve(app: &AppHandle) -> io::Result<Self> {
        let data_dir = portable_data_dir(app)?;
        fs::create_dir_all(&data_dir)?;

        let settings_path = data_dir.join(SETTINGS_FILE_NAME);
        migrate_legacy_data_if_needed(app, &data_dir, &settings_path)?;
        let settings = read_settings(&settings_path)?;
        let workspace_dir = settings
            .map(|value| PathBuf::from(value.current_workspace_path))
            .filter(|path| path.starts_with(&data_dir))
            .unwrap_or_else(|| default_workspace_dir_from_data_dir(&data_dir));
        fs::create_dir_all(&workspace_dir)?;

        Ok(Self {
            data_dir,
            workspace_dir,
            settings_path,
        })
    }
}

fn portable_root_dir() -> io::Result<PathBuf> {
    let executable_path = std::env::current_exe()?;
    let executable_dir = executable_path.parent().ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::Other,
            "failed to resolve executable directory",
        )
    })?;

    if is_cargo_profile_dir(executable_dir) {
        if let Some(target_dir) = executable_dir.parent() {
            if path_file_name_is(target_dir, "target") {
                if let Some(src_tauri_dir) = target_dir.parent() {
                    if path_file_name_is(src_tauri_dir, "src-tauri") {
                        if let Some(app_dir) = src_tauri_dir.parent() {
                            return Ok(app_dir.to_path_buf());
                        }
                    }
                }
            }
        }
    }

    Ok(executable_dir.to_path_buf())
}

fn path_file_name_is(path: &Path, expected: &str) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .map(|name| name.eq_ignore_ascii_case(expected))
        .unwrap_or(false)
}

fn is_cargo_profile_dir(path: &Path) -> bool {
    ["debug", "release"]
        .iter()
        .any(|profile| path_file_name_is(path, profile))
}

fn default_workspace_dir_from_data_dir(data_dir: &Path) -> PathBuf {
    data_dir
        .join(PORTABLE_WORKSPACES_FOLDER)
        .join(DEFAULT_WORKSPACE_FOLDER)
}

fn migrate_legacy_data_if_needed(
    app: &AppHandle,
    data_dir: &Path,
    settings_path: &Path,
) -> io::Result<()> {
    if settings_path.exists() {
        return Ok(());
    }

    let workspace_dir = default_workspace_dir_from_data_dir(data_dir);
    let legacy_settings = read_legacy_settings(app);
    if !workspace_has_data(&workspace_dir) {
        if let Some(source_workspace) = find_legacy_workspace(app, legacy_settings.as_ref()) {
            if source_workspace != workspace_dir {
                copy_dir_recursive(&source_workspace, &workspace_dir)?;
            }
        }
    }

    let mut view_settings = legacy_settings
        .map(|settings| view_settings_file_to_dto(settings.view_settings))
        .unwrap_or_default();
    view_settings.custom_export_directory = None;

    let workspace_path = workspace_dir.to_string_lossy().into_owned();
    let settings = AppSettingsFile {
        schema_version: SCHEMA_VERSION,
        current_workspace_path: workspace_path.clone(),
        recent_workspace_paths: vec![workspace_path],
        view_settings: view_settings_dto_to_file(view_settings),
        updated_at: now_rfc3339(),
    };
    write_toml_file(settings_path, &settings)
}

fn read_legacy_settings(app: &AppHandle) -> Option<AppSettingsFile> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|path| path.join(SETTINGS_FILE_NAME))
        .and_then(|path| read_settings(&path).ok().flatten())
}

fn find_legacy_workspace(
    app: &AppHandle,
    legacy_settings: Option<&AppSettingsFile>,
) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(settings) = legacy_settings {
        candidates.push(PathBuf::from(&settings.current_workspace_path));
        candidates.extend(settings.recent_workspace_paths.iter().map(PathBuf::from));
    }
    candidates.extend(legacy_default_workspace_dirs(app));

    let mut seen = HashSet::new();
    candidates.into_iter().find(|path| {
        let key = path.to_string_lossy().to_string();
        seen.insert(key) && workspace_has_data(path)
    })
}

fn legacy_default_workspace_dirs(app: &AppHandle) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(document_dir) = app.path().document_dir() {
        dirs.push(
            document_dir
                .join("A-Ctrl")
                .join("Workspaces")
                .join(DEFAULT_WORKSPACE_FOLDER),
        );
    }

    if let Ok(home_dir) = app.path().home_dir() {
        dirs.push(
            home_dir
                .join("Documents")
                .join("A-Ctrl")
                .join("Workspaces")
                .join(DEFAULT_WORKSPACE_FOLDER),
        );
    }

    if let Ok(app_data_dir) = app.path().app_data_dir() {
        dirs.push(
            app_data_dir
                .join("Workspaces")
                .join(DEFAULT_WORKSPACE_FOLDER),
        );
    }

    dirs
}

fn workspace_has_data(path: &Path) -> bool {
    path.join(WORKSPACE_FILE_NAME).is_file() || path.join("items").is_dir()
}

fn copy_dir_recursive(source_dir: &Path, target_dir: &Path) -> io::Result<()> {
    fs::create_dir_all(target_dir)?;

    for entry in fs::read_dir(source_dir)? {
        let entry = entry?;
        let source_path = entry.path();
        let target_path = target_dir.join(entry.file_name());

        if entry.file_type()?.is_dir() {
            copy_dir_recursive(&source_path, &target_path)?;
        } else {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(&source_path, &target_path)?;
        }
    }

    Ok(())
}

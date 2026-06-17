fn read_settings(path: &Path) -> io::Result<Option<AppSettingsFile>> {
    if !path.exists() {
        return Ok(None);
    }

    let content = fs::read_to_string(path)?;
    let settings = toml::from_str::<AppSettingsFile>(&content)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;
    Ok(Some(settings))
}

fn write_settings(
    context: &PersistenceContext,
    view_settings: &WorkspaceViewSettingsDto,
) -> io::Result<()> {
    let workspace_path = context.workspace_dir.to_string_lossy().into_owned();
    let existing_settings = read_settings(&context.settings_path)?;
    let mut recent_workspace_paths = existing_settings
        .clone()
        .map(|settings| settings.recent_workspace_paths)
        .unwrap_or_default();
    recent_workspace_paths.retain(|path| path != &workspace_path);
    recent_workspace_paths.insert(0, workspace_path.clone());
    recent_workspace_paths.truncate(10);

    let settings = AppSettingsFile {
        schema_version: SCHEMA_VERSION,
        current_workspace_path: workspace_path,
        recent_workspace_paths,
        view_settings: view_settings_dto_to_file(normalize_view_settings(view_settings.clone())),
        updated_at: now_rfc3339(),
    };
    write_toml_file(&context.settings_path, &settings)
}

fn default_folder_sort_mode() -> String {
    "manual".to_string()
}

fn default_item_sort_mode() -> String {
    "manual".to_string()
}

fn default_app_language() -> String {
    "zh-CN".to_string()
}

fn default_trash_auto_delete_days() -> i64 {
    30
}

fn default_detail_outline_default_open() -> bool {
    true
}

fn default_delete_confirm_enabled() -> bool {
    true
}

fn default_appearance_builtin_preset_id() -> String {
    "default".to_string()
}

fn default_icon_color_mode() -> String {
    "auto".to_string()
}

fn default_favorite_icons() -> Vec<String> {
    [
        "folder",
        "library",
        "file-text",
        "book-open",
        "notebook",
        "layers",
        "sparkles",
        "star",
        "tag",
        "archive",
        "image",
        "video",
        "bot",
        "brain",
        "lightbulb",
        "code",
        "database",
        "briefcase",
        "calendar",
        "circle-dollar-sign",
    ]
    .iter()
    .map(|value| value.to_string())
    .collect()
}

fn default_favorite_colors() -> Vec<String> {
    [
        "#2563eb", "#d18a44", "#2f8f5b", "#d84a3a", "#7c5cff", "#0891b2", "#7a6f62", "#f2b72f",
        "#e98a31", "#c76a91", "#6f91d8", "#64a76d",
    ]
    .iter()
    .map(|value| value.to_string())
    .collect()
}

fn normalize_folder_sort_mode(value: String) -> String {
    match value.as_str() {
        "manual" | "name_asc" | "name_desc" => value,
        _ => default_folder_sort_mode(),
    }
}

fn normalize_item_sort_mode(value: String) -> String {
    match value.as_str() {
        "manual" | "created_desc" | "created_asc" | "name_asc" | "name_desc" => value,
        _ => default_item_sort_mode(),
    }
}

fn normalize_app_language(value: String) -> String {
    match value.as_str() {
        "zh-CN" | "de-DE" | "en-US" | "es-ES" | "pt-BR" | "fr-FR" => value,
        _ => default_app_language(),
    }
}

fn normalize_trash_auto_delete_days(value: i64) -> i64 {
    if value > 0 {
        value
    } else {
        default_trash_auto_delete_days()
    }
}

fn normalize_custom_export_directory(value: Option<String>) -> Option<String> {
    value.and_then(|path| {
        let trimmed = path.trim();
        (!trimmed.is_empty()).then(|| trimmed.to_string())
    })
}

fn normalize_appearance_preset_id(value: String) -> String {
    match value.trim() {
        "default" | "legacyWarm" | "hardYellow" => value.trim().to_string(),
        _ => default_appearance_builtin_preset_id(),
    }
}

fn normalize_appearance_pack_id(value: String) -> String {
    value.trim().to_string()
}

fn normalize_appearance_optional_preset_id(value: String) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        String::new()
    } else {
        trimmed.to_string()
    }
}

fn normalize_appearance_density(value: String) -> String {
    match value.trim() {
        "" | "compact" | "default" | "comfortable" => value.trim().to_string(),
        _ => String::new(),
    }
}

fn normalize_appearance_scale(value: Option<f64>, min: f64, max: f64) -> Option<f64> {
    value.filter(|number| number.is_finite() && *number >= min && *number <= max)
}

fn normalize_appearance_radius_scale(value: Option<f64>) -> Option<f64> {
    const RADIUS_SCALE_VALUES: [f64; 5] = [0.0, 4.0, 6.0, 12.0, 24.0];
    value.filter(|number| {
        number.is_finite()
            && RADIUS_SCALE_VALUES
                .iter()
                .any(|allowed| (*number - *allowed).abs() <= f64::EPSILON)
    })
}

fn normalize_appearance_settings(value: AppearanceSettingsDto) -> AppearanceSettingsDto {
    AppearanceSettingsDto {
        builtin_preset_id: normalize_appearance_preset_id(value.builtin_preset_id),
        active_pack_id: normalize_appearance_pack_id(value.active_pack_id),
        active_pack_preset_id: normalize_appearance_optional_preset_id(value.active_pack_preset_id),
        user_overrides: AppearanceUserOverridesDto {
            density: normalize_appearance_density(value.user_overrides.density),
            font_scale: normalize_appearance_scale(value.user_overrides.font_scale, 0.75, 1.5),
            radius_scale: normalize_appearance_radius_scale(value.user_overrides.radius_scale),
        },
    }
}

fn normalize_favorite_icons(value: Vec<String>) -> Vec<String> {
    let mut icons = Vec::new();
    let mut seen = HashSet::new();
    for icon in value {
        let trimmed = icon.trim();
        if trimmed.is_empty() || !seen.insert(trimmed.to_string()) {
            continue;
        }
        icons.push(trimmed.to_string());
    }

    if icons.is_empty() {
        default_favorite_icons()
    } else {
        icons
    }
}

fn is_safe_hex_color(value: &str) -> bool {
    let trimmed = value.trim();
    (trimmed.len() == 4 || trimmed.len() == 7)
        && trimmed.starts_with('#')
        && trimmed
            .chars()
            .skip(1)
            .all(|value| value.is_ascii_hexdigit())
}

fn normalize_hex_color(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if !is_safe_hex_color(trimmed) {
        return None;
    }

    if trimmed.len() == 4 {
        let chars = trimmed.chars().skip(1).collect::<Vec<_>>();
        return Some(
            format!(
                "#{}{}{}{}{}{}",
                chars[0], chars[0], chars[1], chars[1], chars[2], chars[2]
            )
            .to_lowercase(),
        );
    }

    Some(trimmed.to_lowercase())
}

fn normalize_favorite_colors(value: Vec<String>) -> Vec<String> {
    let mut colors = Vec::new();
    let mut seen = HashSet::new();
    for color in value {
        let Some(normalized) = normalize_hex_color(&color) else {
            continue;
        };

        if !seen.insert(normalized.clone()) {
            continue;
        }

        colors.push(normalized);
    }

    colors
}

fn legacy_icon_color_value(value: &str) -> Option<&'static str> {
    match value.trim() {
        "blue" => Some("#2563eb"),
        "orange" => Some("#d18a44"),
        "green" => Some("#2f8f5b"),
        "red" | "rose" => Some("#d84a3a"),
        "purple" | "violet" => Some("#7c5cff"),
        "cyan" => Some("#0891b2"),
        "gray" => Some("#7a6f62"),
        "yellow" => Some("#f2b72f"),
        "amber" => Some("#e98a31"),
        "pink" => Some("#c76a91"),
        "sky" => Some("#6f91d8"),
        "sage" => Some("#64a76d"),
        _ => None,
    }
}

fn normalize_entity_icon_color(value: Option<EntityIconColorDto>) -> Option<EntityIconColorDto> {
    let color = value?;
    let mode = color.mode.trim();
    if mode == "auto" {
        return Some(EntityIconColorDto {
            mode: default_icon_color_mode(),
            value: None,
        });
    }

    let raw_value = color.value.unwrap_or_default();
    let trimmed_value = raw_value.trim();
    if mode == "custom" {
        if let Some(value) = normalize_hex_color(trimmed_value) {
            return Some(EntityIconColorDto {
                mode: "custom".to_string(),
                value: Some(value),
            });
        }

        return Some(EntityIconColorDto {
            mode: default_icon_color_mode(),
            value: None,
        });
    }

    if mode == "preset" {
        if matches!(
            trimmed_value,
            "auto" | "accent" | "folder" | "collection" | "project"
        ) {
            return Some(EntityIconColorDto {
                mode: default_icon_color_mode(),
                value: None,
            });
        }

        if let Some(value) = normalize_hex_color(trimmed_value)
            .or_else(|| legacy_icon_color_value(trimmed_value).map(|value| value.to_string()))
        {
            return Some(EntityIconColorDto {
                mode: "custom".to_string(),
                value: Some(value),
            });
        }
    }

    Some(EntityIconColorDto {
        mode: default_icon_color_mode(),
        value: None,
    })
}

fn normalize_view_settings(view_settings: WorkspaceViewSettingsDto) -> WorkspaceViewSettingsDto {
    WorkspaceViewSettingsDto {
        folder_sort_mode: normalize_folder_sort_mode(view_settings.folder_sort_mode),
        item_sort_mode: normalize_item_sort_mode(view_settings.item_sort_mode),
        language: normalize_app_language(view_settings.language),
        trash_auto_delete_days: normalize_trash_auto_delete_days(
            view_settings.trash_auto_delete_days,
        ),
        custom_export_directory: normalize_custom_export_directory(
            view_settings.custom_export_directory,
        ),
        dialog_quick_close_enabled: view_settings.dialog_quick_close_enabled,
        dialog_quick_close_prompted: view_settings.dialog_quick_close_prompted,
        detail_outline_default_open: view_settings.detail_outline_default_open,
        delete_confirm_enabled: view_settings.delete_confirm_enabled,
        appearance: normalize_appearance_settings(view_settings.appearance),
        favorite_icons: normalize_favorite_icons(view_settings.favorite_icons),
        favorite_colors: normalize_favorite_colors(view_settings.favorite_colors),
    }
}

fn view_settings_file_to_dto(view_settings: AppViewSettingsFile) -> WorkspaceViewSettingsDto {
    normalize_view_settings(WorkspaceViewSettingsDto {
        folder_sort_mode: view_settings.folder_sort_mode,
        item_sort_mode: view_settings.item_sort_mode,
        language: view_settings.language,
        trash_auto_delete_days: view_settings.trash_auto_delete_days,
        custom_export_directory: view_settings.custom_export_directory,
        dialog_quick_close_enabled: view_settings.dialog_quick_close_enabled,
        dialog_quick_close_prompted: view_settings.dialog_quick_close_prompted,
        detail_outline_default_open: view_settings.detail_outline_default_open,
        delete_confirm_enabled: view_settings.delete_confirm_enabled,
        appearance: view_settings.appearance,
        favorite_icons: view_settings.favorite_icons,
        favorite_colors: view_settings.favorite_colors,
    })
}

fn view_settings_dto_to_file(view_settings: WorkspaceViewSettingsDto) -> AppViewSettingsFile {
    let view_settings = normalize_view_settings(view_settings);
    AppViewSettingsFile {
        folder_sort_mode: view_settings.folder_sort_mode,
        item_sort_mode: view_settings.item_sort_mode,
        language: view_settings.language,
        trash_auto_delete_days: view_settings.trash_auto_delete_days,
        custom_export_directory: view_settings.custom_export_directory,
        dialog_quick_close_enabled: view_settings.dialog_quick_close_enabled,
        dialog_quick_close_prompted: view_settings.dialog_quick_close_prompted,
        detail_outline_default_open: view_settings.detail_outline_default_open,
        delete_confirm_enabled: view_settings.delete_confirm_enabled,
        appearance: view_settings.appearance,
        favorite_icons: view_settings.favorite_icons,
        favorite_colors: view_settings.favorite_colors,
    }
}

fn default_export_dir(app: &AppHandle) -> io::Result<PathBuf> {
    let context = PersistenceContext::resolve(app)?;
    Ok(context.workspace_dir.join(DEFAULT_EXPORT_FOLDER))
}

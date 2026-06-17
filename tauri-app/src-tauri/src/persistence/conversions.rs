fn folder_file_to_dto(folder: FolderNodeFile) -> FolderNodeDto {
    FolderNodeDto {
        id: folder.id,
        name: folder.name,
        icon: non_empty(folder.icon),
        icon_color: normalize_entity_icon_color(folder.icon_color),
        parent_id: if folder.parent_id.is_empty() {
            None
        } else {
            Some(folder.parent_id)
        },
        order: folder.order,
        linked_project_ids: folder.linked_project_ids,
        status: non_empty(folder.status),
    }
}

fn project_file_to_dto(project: WorkspaceProjectFile) -> WorkspaceProjectDto {
    WorkspaceProjectDto {
        id: project.id,
        name: project.name,
        description: project.description,
        accent: project.accent,
    }
}

fn session_file_to_dto(session: SessionFolderFile) -> SessionFolderDto {
    SessionFolderDto {
        id: session.id,
        project_id: session.project_id,
        title: session.title,
        icon: non_empty(session.icon),
        icon_color: normalize_entity_icon_color(session.icon_color),
        created_at: session.created_at,
        order: session.order,
        model: session.model,
        platform: String::new(),
        note: session.note,
        status: session.status,
        previous_status: non_empty(session.previous_status),
    }
}

fn append_builtin_custom_field(
    extra_fields: &mut Vec<RecordFieldDto>,
    existing_labels: &mut HashSet<String>,
    labels: &[&str],
    value: &str,
) {
    let trimmed_value = value.trim();
    if trimmed_value.is_empty() || labels.is_empty() {
        return;
    }

    if labels
        .iter()
        .any(|label| existing_labels.contains(&label.trim().to_lowercase()))
    {
        return;
    }

    let label = labels[0].trim();
    if label.is_empty() {
        return;
    }

    let index = extra_fields.len() + 1;
    existing_labels.insert(label.to_lowercase());
    extra_fields.push(RecordFieldDto {
        id: Some(format!("field-builtin-{}", index)),
        key: Some(format!("builtin_{}", index)),
        field_type: Some("text".to_string()),
        order: Some((index * 10) as i64),
        label: label.to_string(),
        value: trimmed_value.to_string(),
        original_value: None,
        assets: Vec::new(),
        children: Vec::new(),
    });
}

fn is_auth_method_record_field(label: &str, key: &str) -> bool {
    label.trim() == "鉴权方式"
        || key.trim().eq_ignore_ascii_case("auth_method")
        || key.trim().eq_ignore_ascii_case("authmethod")
}

fn without_auth_method_record_fields(fields: Vec<RecordFieldFile>) -> Vec<RecordFieldFile> {
    fields
        .into_iter()
        .filter_map(|mut field| {
            if is_auth_method_record_field(&field.label, &field.key) {
                return None;
            }

            field.children = without_auth_method_record_fields(field.children);
            Some(field)
        })
        .collect()
}

fn entry_file_to_dto(entry: EntryFile) -> GenerationRecordDto {
    let builtin = entry.builtin;
    let mut extra_fields: Vec<RecordFieldDto> =
        without_auth_method_record_fields(entry.custom_fields)
            .into_iter()
            .map(record_field_to_dto)
            .collect();
    let mut existing_labels: HashSet<String> = extra_fields
        .iter()
        .map(|field| field.label.trim().to_lowercase())
        .filter(|label| !label.is_empty())
        .collect();

    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["请求编号"],
        &builtin.request_id,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["提示词"],
        &builtin.prompt,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["时长"],
        &builtin.duration,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["平台"],
        &builtin.platform,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["来源账户", "生成时账户"],
        &builtin.source_account,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["花费"],
        &builtin.cost_label,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["状态码"],
        &builtin.status_code,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["运行编号"],
        &builtin.runner_id,
    );
    append_builtin_custom_field(
        &mut extra_fields,
        &mut existing_labels,
        &["请求详情 JSON"],
        &builtin.json_payload,
    );

    GenerationRecordDto {
        id: entry.item_id,
        session_id: entry.session_id,
        title: entry.title,
        icon: non_empty(entry.icon),
        icon_color: normalize_entity_icon_color(entry.icon_color),
        created_at: entry.created_at,
        order: entry.order,
        last_viewed_at: non_empty(builtin.last_viewed_at).unwrap_or(entry.updated_at),
        model: builtin.model,
        platform: builtin.platform,
        request_id: builtin.request_id,
        prompt: builtin.prompt,
        seed: builtin.seed,
        duration: builtin.duration,
        generation_elapsed: non_empty(builtin.generation_elapsed),
        cost_usd: builtin.cost_usd,
        cost_label: builtin.cost_label,
        status_code: non_empty(builtin.status_code),
        endpoint: non_empty(builtin.endpoint),
        runner_id: non_empty(builtin.runner_id),
        auth_method: None,
        source_account: non_empty(builtin.source_account),
        json_payload: non_empty(builtin.json_payload),
        field_labels: if entry.builtin_labels.is_empty() {
            None
        } else {
            Some(entry.builtin_labels)
        },
        tags: entry.tags,
        status: entry.status,
        previous_status: non_empty(entry.previous_status),
        starred_at: entry.starred_at,
        poster: RecordPosterDto {
            background: entry.poster.background,
            glow: entry.poster.glow,
            label: entry.poster.label,
        },
        inputs: entry.inputs.into_iter().map(entry_asset_to_dto).collect(),
        outputs: entry.outputs.into_iter().map(entry_asset_to_dto).collect(),
        detail_layout: entry.detail_layout,
        form_fields: without_auth_method_record_fields(entry.form_fields)
            .into_iter()
            .map(record_field_to_dto)
            .collect(),
        extra_fields,
        notes: builtin.notes,
    }
}

fn folder_dto_to_file(folder: FolderNodeDto) -> FolderNodeFile {
    FolderNodeFile {
        id: folder.id,
        name: folder.name,
        icon: folder.icon.unwrap_or_default(),
        icon_color: normalize_entity_icon_color(folder.icon_color),
        parent_id: folder.parent_id.unwrap_or_default(),
        order: folder.order,
        linked_project_ids: folder.linked_project_ids,
        status: folder.status.unwrap_or_else(|| "active".to_string()),
    }
}

fn project_dto_to_file(project: WorkspaceProjectDto) -> WorkspaceProjectFile {
    WorkspaceProjectFile {
        id: project.id,
        name: project.name,
        description: project.description,
        accent: project.accent,
    }
}

fn session_dto_to_file(session: SessionFolderDto) -> SessionFolderFile {
    SessionFolderFile {
        id: session.id,
        project_id: session.project_id,
        title: session.title,
        icon: session.icon.unwrap_or_default(),
        icon_color: normalize_entity_icon_color(session.icon_color),
        created_at: session.created_at,
        order: session.order,
        model: session.model,
        platform: String::new(),
        note: session.note,
        status: session.status,
        previous_status: session.previous_status.unwrap_or_default(),
    }
}

fn record_field_to_dto(field: RecordFieldFile) -> RecordFieldDto {
    RecordFieldDto {
        id: non_empty(field.id),
        key: non_empty(field.key),
        field_type: non_empty(field.field_type),
        order: Some(field.order),
        label: field.label,
        value: field.value,
        original_value: non_empty(field.original_value),
        assets: field.assets.into_iter().map(entry_asset_to_dto).collect(),
        children: field
            .children
            .into_iter()
            .map(record_field_to_dto)
            .collect(),
    }
}

fn entry_asset_to_dto(asset: EntryAssetFile) -> AssetAttachmentDto {
    AssetAttachmentDto {
        id: asset.id,
        name: asset.name,
        kind: asset.kind,
        role: asset.role,
        source: asset.source,
        original_source: non_empty(asset.original_source),
        status: asset.status,
        size: non_empty(asset.size_label),
        duration: asset.duration,
        resolution: asset.resolution,
        mime_type: asset.mime_type,
        size_bytes: asset.size_bytes,
        origin: non_empty(asset.origin),
        storage: non_empty(asset.storage),
        relative_path: non_empty(asset.path),
        original_file_name: non_empty(asset.original_file_name),
        checksum: asset.checksum,
        embedded_text: asset.embedded_text,
        embedded_base64: None,
        embedded_data_base64: None,
    }
}

fn dto_to_entry_file(
    record: &GenerationRecordDto,
    session: Option<&&SessionFolderDto>,
    project_id: String,
    folder_id: String,
    folder_path_snapshot: Vec<String>,
    updated_at: String,
    inputs: Vec<EntryAssetFile>,
    outputs: Vec<EntryAssetFile>,
    form_fields: Vec<RecordFieldFile>,
    custom_fields: Vec<RecordFieldFile>,
) -> EntryFile {
    EntryFile {
        schema_version: SCHEMA_VERSION,
        item_id: record.id.clone(),
        title: record.title.clone(),
        icon: record.icon.clone().unwrap_or_default(),
        icon_color: normalize_entity_icon_color(record.icon_color.clone()),
        status: record.status.clone(),
        previous_status: record.previous_status.clone().unwrap_or_default(),
        starred_at: record.starred_at.clone(),
        created_at: normalize_timestamp(&record.created_at),
        updated_at,
        order: record.order,
        session_id: record.session_id.clone(),
        project_id,
        folder_id,
        collection_id: session.map(|value| value.id.clone()).unwrap_or_default(),
        folder_path_snapshot,
        collection_name_snapshot: session.map(|value| value.title.clone()).unwrap_or_default(),
        builtin: BuiltinFieldsFile {
            request_id: record.request_id.clone(),
            prompt: record.prompt.clone(),
            seed: record.seed.clone(),
            duration: record.duration.clone(),
            model: record.model.clone(),
            platform: record.platform.clone(),
            generation_elapsed: record.generation_elapsed.clone().unwrap_or_default(),
            source_account: record.source_account.clone().unwrap_or_default(),
            cost_usd: record.cost_usd,
            cost_label: record.cost_label.clone(),
            status_code: record.status_code.clone().unwrap_or_default(),
            endpoint: record.endpoint.clone().unwrap_or_default(),
            runner_id: record.runner_id.clone().unwrap_or_default(),
            auth_method: String::new(),
            json_payload: record.json_payload.clone().unwrap_or_default(),
            notes: record.notes.clone(),
            last_viewed_at: normalize_timestamp(&record.last_viewed_at),
        },
        builtin_labels: record.field_labels.clone().unwrap_or_default(),
        tags: record.tags.clone(),
        poster: RecordPosterFile {
            background: record.poster.background.clone(),
            glow: record.poster.glow.clone(),
            label: record.poster.label.clone(),
        },
        inputs,
        outputs,
        detail_layout: record.detail_layout.clone(),
        form_fields,
        custom_fields,
    }
}

fn collect_record_field_assets(fields: &[RecordFieldDto], assets: &mut Vec<AssetAttachmentDto>) {
    for field in fields {
        if field.children.is_empty() {
            assets.extend(field.assets.iter().cloned());
        }
        collect_record_field_assets(&field.children, assets);
    }
}

fn persist_record_fields(
    item_dir: &Path,
    fields: &[RecordFieldDto],
    import_temp_dir: &Path,
) -> io::Result<Vec<RecordFieldFile>> {
    let mut flat_assets = Vec::new();
    collect_record_field_assets(fields, &mut flat_assets);
    let persisted_assets = persist_assets(item_dir, "fields", &flat_assets, import_temp_dir)?;
    let mut assets_iter = persisted_assets.into_iter();
    Ok(fields
        .iter()
        .enumerate()
        .map(|(index, field)| record_field_dto_to_file(field, index, &mut assets_iter))
        .collect())
}

fn record_field_dto_to_file(
    field: &RecordFieldDto,
    index: usize,
    assets_iter: &mut std::vec::IntoIter<EntryAssetFile>,
) -> RecordFieldFile {
    let assets = if field.children.is_empty() {
        (0..field.assets.len())
            .filter_map(|_| assets_iter.next())
            .collect()
    } else {
        Vec::new()
    };

    RecordFieldFile {
        id: field
            .id
            .clone()
            .unwrap_or_else(|| format!("field-{}", index + 1)),
        key: field
            .key
            .clone()
            .unwrap_or_else(|| format!("field_{}", index + 1)),
        field_type: field
            .field_type
            .clone()
            .unwrap_or_else(|| "text".to_string()),
        order: field.order.unwrap_or(((index + 1) * 10) as i64),
        label: field.label.clone(),
        value: if field.children.is_empty() {
            field.value.clone()
        } else {
            String::new()
        },
        original_value: if field.children.is_empty() {
            field.original_value.clone().unwrap_or_default()
        } else {
            String::new()
        },
        assets,
        children: field
            .children
            .iter()
            .enumerate()
            .map(|(child_index, child)| record_field_dto_to_file(child, child_index, assets_iter))
            .collect(),
    }
}

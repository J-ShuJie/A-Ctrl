use super::*;

struct TestDir {
    path: PathBuf,
}

impl TestDir {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!(
            "a-ctrl-persistence-{name}-{}-{}",
            std::process::id(),
            compact_timestamp_for_id()
        ));
        fs::create_dir_all(&path).unwrap();
        Self { path }
    }

    fn context(&self) -> PersistenceContext {
        PersistenceContext {
            data_dir: self.path.join("data"),
            workspace_dir: self.path.join("workspace"),
            settings_path: self.path.join("data").join(SETTINGS_FILE_NAME),
        }
    }
}

impl Drop for TestDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn test_workspace_file() -> WorkspaceFile {
    WorkspaceFile {
        schema_version: SCHEMA_VERSION,
        workspace_id: "workspace-default".to_string(),
        name: DEFAULT_WORKSPACE_NAME.to_string(),
        created_at: "2024-01-01T00:00:00Z".to_string(),
        updated_at: "2024-01-01T00:00:00Z".to_string(),
        stats: WorkspaceStatsDto {
            local_storage_label: String::new(),
            expiring_soon: 0,
            unsynced_count: 0,
            pending_metadata: 0,
        },
        folders: Vec::new(),
        project_buckets: Vec::new(),
        collections: Vec::new(),
        record_ids: None,
        presets: Vec::new(),
    }
}

#[test]
fn xiaoyunque_video_bytes_rejects_html_body() {
    assert!(!looks_like_video_bytes(
        b"<!doctype html><html><head></head><body></body></html>"
    ));
}

#[test]
fn xiaoyunque_video_bytes_accepts_mp4_body() {
    assert!(looks_like_video_bytes(
        b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"
    ));
}

#[test]
fn xiaoyunque_visible_text_extracts_message_and_result_times() {
    let parsed = parse_xiaoyunque_visible_text(
        "对话回放\nSeedance 2.0 VIP · 720P\n提示词\n2026/5/5 01:47:23\n2026/5/5 01:53:08",
    );
    assert_eq!(parsed.submitted_at, "2026/5/5 01:47:23");
    assert_eq!(parsed.result_at, "2026/5/5 01:53:08");
    assert_eq!(parsed.created_at, "2026/5/5 01:53:08");
}

#[test]
fn xiaoyunque_visible_text_does_not_duplicate_single_time() {
    let parsed =
        parse_xiaoyunque_visible_text("Seedance 2.0 VIP · 720P\n提示词\n2026/5/5 01:53:08");
    assert_eq!(parsed.submitted_at, "");
    assert_eq!(parsed.result_at, "2026/5/5 01:53:08");
}

#[test]
fn xiaoyunque_video_quality_uses_model_resolution_token() {
    assert_eq!(
        extract_xiaoyunque_video_quality("Seedance 2.0 VIP · 720P"),
        Some("720P".to_string())
    );
}

#[test]
fn xiaoyunque_generation_elapsed_is_computed_from_message_and_result_times() {
    assert_eq!(
        format_xiaoyunque_generation_elapsed("2026/5/5 01:47:23", "2026/5/5 01:53:08"),
        "5m45s"
    );
}

#[test]
fn xiaoyunque_api_payload_reuses_existing_draft_builder() {
    let prompt = "提示词";
    let image_one = "https://everphoto-media.jianying.com/origin/image-one";
    let image_two = "https://everphoto-media.jianying.com/origin/image-two";
    let video = "https://v.example.com/result.mp4";
    let tool_data = serde_json::json!({
        "tool_name": "biz/x_tool_name_video_part",
        "param": serde_json::json!({
            "prompt": prompt,
            "model": "seedance2.0_vision",
            "resolution": "720p",
            "images": [
                { "url": image_one },
                { "url": image_two }
            ]
        }).to_string(),
    })
    .to_string();
    let predict_data = serde_json::json!({
        "generate_start_time": 1778289169,
    })
    .to_string();
    let video_data = serde_json::json!({
        "video": {
            "download_url": video,
            "metadata": {
                "width": 1280,
                "height": 720,
                "duration_ms": 10000,
            }
        }
    })
    .to_string();
    let payload = serde_json::json!({
        "ret": "0",
        "data": {
            "thread": {
                "thread_id": "thread-1",
                "title": "标题",
                "run_list": [{
                    "created_at": 1778289163,
                    "updated_at": 1778289726,
                    "completed_at": 1778289726,
                    "entry_list": [
                        {
                            "type": 1,
                            "message": {
                                "created_at": 1778289163,
                                "content": [{
                                    "type": "data",
                                    "sub_type": "biz/x_data_direct_tool_call_req",
                                    "data": tool_data,
                                }]
                            }
                        },
                        {
                            "type": 1,
                            "message": {
                                "created_at": 1778289169,
                                "content": [{
                                    "type": "data",
                                    "sub_type": "biz/x_data_predict_info",
                                    "data": predict_data,
                                }]
                            }
                        },
                        {
                            "type": 2,
                            "artifact": {
                                "updated_at": 1778289726,
                                "content": [{
                                    "type": "data",
                                    "sub_type": "biz/x_data_video",
                                    "data": video_data,
                                }]
                            }
                        }
                    ]
                }]
            }
        }
    });

    let page = build_xiaoyunque_page_data_from_share_payload(&payload).unwrap();
    assert!(page.visible_text.contains("Seedance 2.0 VIP · 720P"));
    assert!(page.visible_text.contains(prompt));

    let url =
        reqwest::Url::parse("https://xyq.jianying.com/replay?thread_id=thread-1&share_id=share-1")
            .unwrap();
    let draft = build_xiaoyunque_import_draft(url, page);
    assert_eq!(draft.platform, "小云雀");
    assert_eq!(draft.request_id, "share-1");
    assert_eq!(draft.prompt, prompt);
    assert_eq!(draft.model, "Seedance 2.0 VIP · 720P");
    assert_eq!(draft.created_at, "2026/5/9 09:22:06");
    assert_eq!(draft.generation_elapsed, "9m17s");
    assert_eq!(draft.custom_fields[0].value, "720P");

    assert_eq!(draft.prompt_assets.len(), 2);
    assert_eq!(draft.prompt_assets[0].name, "图片1");
    assert_eq!(draft.prompt_assets[0].source, image_one);
    assert_eq!(draft.prompt_assets[0].source_type, "url");
    assert_eq!(
        draft.prompt_assets[0].original_source.as_deref(),
        Some(image_one)
    );
    assert_eq!(draft.prompt_assets[0].local_source_path, None);

    assert_eq!(draft.result_assets.len(), 1);
    assert_eq!(draft.result_assets[0].name, "Result");
    assert_eq!(draft.result_assets[0].source, video);
    assert_eq!(draft.result_assets[0].source_type, "url");
    assert_eq!(
        draft.result_assets[0].original_source.as_deref(),
        Some(video)
    );
    assert_eq!(draft.result_assets[0].local_source_path, None);
    assert_eq!(draft.result_assets[0].duration.as_deref(), Some("10s"));
    assert_eq!(
        draft.result_assets[0].resolution.as_deref(),
        Some("1280x720")
    );

    let payload = serde_json::from_str::<serde_json::Value>(&draft.json_payload).unwrap();
    assert_eq!(
        payload.get("shareId").and_then(serde_json::Value::as_str),
        Some("share-1")
    );
    assert_eq!(
        payload.get("threadId").and_then(serde_json::Value::as_str),
        Some("thread-1")
    );
}

#[test]
fn xiaoyunque_api_payload_falls_back_when_model_mapping_is_unknown() {
    let tool_data = serde_json::json!({
        "tool_name": "biz/x_tool_name_video_part",
        "param": serde_json::json!({
            "prompt": "提示词",
            "model": "unknown_model",
            "resolution": "720p",
            "images": [{ "url": "https://everphoto-media.jianying.com/origin/image-one" }]
        }).to_string(),
    })
    .to_string();
    let video_data = serde_json::json!({
        "video": {
            "download_url": "https://v.example.com/result.mp4",
            "metadata": { "width": 1280, "height": 720, "duration_ms": 10000 }
        }
    })
    .to_string();
    let payload = serde_json::json!({
        "ret": "0",
        "data": {
            "thread": {
                "run_list": [{
                    "entry_list": [
                        {
                            "message": {
                                "content": [{
                                    "sub_type": "biz/x_data_direct_tool_call_req",
                                    "data": tool_data,
                                }]
                            }
                        },
                        {
                            "artifact": {
                                "content": [{
                                    "sub_type": "biz/x_data_video",
                                    "data": video_data,
                                }]
                            }
                        }
                    ]
                }]
            }
        }
    });

    assert!(build_xiaoyunque_page_data_from_share_payload(&payload).is_none());
}

fn test_entry_file(id: &str) -> EntryFile {
    EntryFile {
        schema_version: SCHEMA_VERSION,
        item_id: id.to_string(),
        title: format!("Record {id}"),
        icon: String::new(),
        icon_color: None,
        status: "active".to_string(),
        previous_status: String::new(),
        starred_at: None,
        created_at: "2024-01-01T00:00:00Z".to_string(),
        updated_at: "2024-01-01T00:00:00Z".to_string(),
        order: None,
        session_id: String::new(),
        project_id: String::new(),
        folder_id: String::new(),
        collection_id: String::new(),
        folder_path_snapshot: Vec::new(),
        collection_name_snapshot: String::new(),
        builtin: BuiltinFieldsFile {
            last_viewed_at: "2024-01-01T00:00:00Z".to_string(),
            ..BuiltinFieldsFile::default()
        },
        builtin_labels: HashMap::new(),
        tags: Vec::new(),
        poster: RecordPosterFile {
            background: String::new(),
            glow: String::new(),
            label: String::new(),
        },
        inputs: Vec::new(),
        outputs: Vec::new(),
        detail_layout: Vec::new(),
        form_fields: Vec::new(),
        custom_fields: Vec::new(),
    }
}

fn test_asset(source: String) -> AssetAttachmentDto {
    AssetAttachmentDto {
        id: "asset-1".to_string(),
        name: "source.png".to_string(),
        kind: "image".to_string(),
        role: "input".to_string(),
        source,
        original_source: None,
        status: "ready".to_string(),
        size: None,
        duration: None,
        resolution: None,
        mime_type: None,
        size_bytes: None,
        origin: None,
        storage: None,
        relative_path: None,
        original_file_name: Some("source.png".to_string()),
        checksum: None,
        embedded_text: None,
        embedded_base64: None,
        embedded_data_base64: None,
    }
}

fn write_test_zip(path: &Path, entries: &[(&str, &[u8])]) {
    let file = File::create(path).unwrap();
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);

    for (name, content) in entries {
        zip.start_file(*name, options).unwrap();
        zip.write_all(content).unwrap();
    }

    zip.finish().unwrap();
}

fn read_zip_entry_string(path: &Path, name: &str) -> String {
    let file = File::open(path).unwrap();
    let mut archive = ZipArchive::new(file).unwrap();
    let mut entry = archive.by_name(name).unwrap();
    let mut content = String::new();
    entry.read_to_string(&mut content).unwrap();
    content
}

fn zip_entry_names(path: &Path) -> Vec<String> {
    let file = File::open(path).unwrap();
    let mut archive = ZipArchive::new(file).unwrap();
    (0..archive.len())
        .map(|index| archive.by_index(index).unwrap().name().to_string())
        .collect()
}

fn detail_word_test_document() -> DetailWordExportDocumentDto {
    DetailWordExportDocumentDto {
        title: "Project <A>".to_string(),
        exported_at: "2024-01-02T03:04:05Z".to_string(),
        required_block_ids: vec!["summary".to_string(), "prompt".to_string()],
        blocks: vec![
            DetailWordExportBlockDto {
                id: "summary".to_string(),
                kind: "heading".to_string(),
                label: "Summary".to_string(),
                level: Some(1),
                value: None,
                headers: Vec::new(),
                rows: Vec::new(),
            },
            DetailWordExportBlockDto {
                id: "prompt".to_string(),
                kind: "field".to_string(),
                label: "Prompt".to_string(),
                level: Some(2),
                value: Some("Line 1\nLine 2".to_string()),
                headers: Vec::new(),
                rows: Vec::new(),
            },
            DetailWordExportBlockDto {
                id: "params".to_string(),
                kind: "table".to_string(),
                label: "Params".to_string(),
                level: Some(2),
                value: None,
                headers: vec!["Field".to_string(), "Value".to_string()],
                rows: vec![vec!["Duration".to_string(), "5s".to_string()]],
            },
        ],
    }
}

#[test]
fn load_snapshot_fails_closed_when_workspace_file_missing_but_items_exist() {
    let temp = TestDir::new("missing-workspace-file");
    let context = temp.context();
    fs::create_dir_all(context.workspace_dir.join("items")).unwrap();

    let error = load_snapshot_from_disk(&context).unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn load_snapshot_fails_closed_when_entry_file_is_invalid() {
    let temp = TestDir::new("fail-invalid-entry");
    let context = temp.context();
    fs::create_dir_all(&context.workspace_dir).unwrap();
    write_toml_file(
        &context.workspace_dir.join(WORKSPACE_FILE_NAME),
        &test_workspace_file(),
    )
    .unwrap();

    let good_item_dir = context.workspace_dir.join("items").join("good");
    fs::create_dir_all(&good_item_dir).unwrap();
    write_toml_file(&good_item_dir.join("entry.toml"), &test_entry_file("good")).unwrap();

    let bad_item_dir = context.workspace_dir.join("items").join("bad");
    fs::create_dir_all(&bad_item_dir).unwrap();
    fs::write(bad_item_dir.join("entry.toml"), "not = [valid").unwrap();

    let error = load_snapshot_from_disk(&context).unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
    assert!(bad_item_dir.exists());
}

#[test]
fn load_snapshot_ignores_items_not_listed_in_manifest_record_ids() {
    let temp = TestDir::new("filter-manifest-record-ids");
    let context = temp.context();
    fs::create_dir_all(&context.workspace_dir).unwrap();
    let mut workspace_file = test_workspace_file();
    workspace_file.record_ids = Some(vec!["good".to_string()]);
    write_toml_file(
        &context.workspace_dir.join(WORKSPACE_FILE_NAME),
        &workspace_file,
    )
    .unwrap();

    let good_item_dir = context.workspace_dir.join("items").join("good");
    fs::create_dir_all(&good_item_dir).unwrap();
    write_toml_file(&good_item_dir.join("entry.toml"), &test_entry_file("good")).unwrap();

    let stale_item_dir = context.workspace_dir.join("items").join("stale");
    fs::create_dir_all(&stale_item_dir).unwrap();
    write_toml_file(
        &stale_item_dir.join("entry.toml"),
        &test_entry_file("stale"),
    )
    .unwrap();

    let snapshot = load_snapshot_from_disk(&context).unwrap().unwrap();

    assert_eq!(snapshot.records.len(), 1);
    assert_eq!(snapshot.records[0].id, "good");
}

#[test]
fn persist_assets_errors_when_local_source_is_missing() {
    let temp = TestDir::new("missing-local-asset");
    let missing_source = temp.path.join("missing.png");
    let asset = test_asset(missing_source.to_string_lossy().into_owned());

    let error = persist_assets(
        &temp.path.join("item"),
        "inputs",
        &[asset],
        &temp.path.join("imports"),
    )
    .unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::NotFound);
}

#[test]
fn persist_assets_falls_back_when_internal_remote_asset_has_no_file() {
    let temp = TestDir::new("missing-internal-remote-asset");
    let mut asset = test_asset("https://example.com/source.png".to_string());
    asset.status = "imported".to_string();
    asset.storage = Some("internal".to_string());

    let persisted_assets = persist_assets(
        &temp.path.join("item"),
        "inputs",
        &[asset],
        &temp.path.join("imports"),
    )
    .unwrap();

    assert_eq!(persisted_assets.len(), 1);
    assert_eq!(persisted_assets[0].source, "https://example.com/source.png");
    assert_eq!(persisted_assets[0].status, "expiring");
    assert_eq!(persisted_assets[0].path, "");
    assert_eq!(persisted_assets[0].storage, "external");
}

#[test]
fn persist_assets_falls_back_when_temp_source_is_missing() {
    let temp = TestDir::new("missing-temp-asset");
    let missing_source = temp.path.join("imports").join("source.png");
    let mut asset = test_asset(missing_source.to_string_lossy().into_owned());
    asset.original_source = Some("https://example.com/source.png".to_string());
    asset.status = "imported".to_string();
    asset.storage = Some("internal".to_string());

    let persisted_assets = persist_assets(
        &temp.path.join("item"),
        "inputs",
        &[asset],
        &temp.path.join("imports"),
    )
    .unwrap();

    assert_eq!(persisted_assets.len(), 1);
    assert_eq!(persisted_assets[0].source, "https://example.com/source.png");
    assert_eq!(persisted_assets[0].status, "expiring");
    assert_eq!(persisted_assets[0].path, "");
    assert_eq!(persisted_assets[0].storage, "external");
}

#[test]
fn persist_assets_reuses_existing_file_when_temp_source_is_missing() {
    let temp = TestDir::new("reuse-existing-asset");
    let item_dir = temp.path.join("item");
    let inputs_dir = item_dir.join("inputs");
    fs::create_dir_all(&inputs_dir).unwrap();
    fs::write(inputs_dir.join("source.png"), b"image").unwrap();

    let mut entry = test_entry_file("item");
    entry.inputs.push(EntryAssetFile {
        id: "asset-1".to_string(),
        name: "source.png".to_string(),
        kind: "image".to_string(),
        role: "input".to_string(),
        source: "https://example.com/source.png".to_string(),
        original_source: "https://example.com/source.png".to_string(),
        status: "imported".to_string(),
        path: "inputs/source.png".to_string(),
        origin: "imported".to_string(),
        storage: "internal".to_string(),
        original_file_name: "source.png".to_string(),
        size_label: String::new(),
        mime_type: None,
        size_bytes: None,
        duration: None,
        resolution: None,
        checksum: None,
        embedded_text: None,
    });
    write_toml_file(&item_dir.join("entry.toml"), &entry).unwrap();

    let missing_source = temp.path.join("imports").join("source.png");
    let mut asset = test_asset(missing_source.to_string_lossy().into_owned());
    asset.original_source = Some("https://example.com/source.png".to_string());
    asset.status = "imported".to_string();
    asset.storage = Some("internal".to_string());

    let persisted_assets =
        persist_assets(&item_dir, "inputs", &[asset], &temp.path.join("imports")).unwrap();

    assert_eq!(persisted_assets.len(), 1);
    assert_eq!(persisted_assets[0].source, "https://example.com/source.png");
    assert_eq!(persisted_assets[0].status, "imported");
    assert_eq!(persisted_assets[0].path, "inputs/source.png");
    assert_eq!(persisted_assets[0].storage, "internal");
}

#[test]
fn persist_assets_allows_external_imported_asset_without_local_file() {
    let temp = TestDir::new("external-imported-asset");
    let mut asset = test_asset("https://example.com/source.png".to_string());
    asset.status = "imported".to_string();
    asset.storage = Some("external".to_string());

    let persisted_assets = persist_assets(
        &temp.path.join("item"),
        "inputs",
        &[asset],
        &temp.path.join("imports"),
    )
    .unwrap();

    assert_eq!(persisted_assets.len(), 1);
    assert_eq!(persisted_assets[0].path, "");
    assert_eq!(persisted_assets[0].storage, "external");
}

#[test]
fn parse_next_flight_text_header_supports_inline_text() {
    let parsed = parse_next_flight_text_header("3f:T5,hello").unwrap();

    assert_eq!(parsed.0, "3f");
    assert_eq!(parsed.1, 5);
    assert_eq!(parsed.2, "hello");
}

#[test]
fn parse_fal_share_html_resolves_prompt_text_refs_and_inlines_json_input() {
    let html = r#"
<!DOCTYPE html>
<html>
<body>
<script>self.__next_f.push([1,"3f:Tf,"])</script>
<script>self.__next_f.push([1,"完整提示词"])</script>
<script>self.__next_f.push([1,"1c:[\"$\",\"$L3e\",null,{\"initialInput\":{\"prompt\":\"$3f\",\"start_image_url\":\"https://v3.fal.media/files/input.png\",\"duration\":\"9\",\"negative_prompt\":\"bad anatomy\"},\"requestData\":{\"request_id\":\"req_123\",\"json_input\":\"$1c:props:initialInput\",\"json_output\":{\"video\":{\"url\":\"https://v3.fal.media/files/output.mp4\"}},\"status_code\":200}}]\n"])</script>
</body>
</html>
"#;

    let url = reqwest::Url::parse("https://fal.ai/models/fal-ai/demo?share=test-share").unwrap();
    let parsed = parse_fal_share_html(html, &url).unwrap();

    assert_eq!(
        parsed
            .initial_input
            .get("prompt")
            .and_then(serde_json::Value::as_str),
        Some("完整提示词")
    );
    assert_eq!(
        parsed
            .request_data
            .get("json_input")
            .and_then(serde_json::Value::as_object)
            .and_then(|input| input.get("prompt"))
            .and_then(serde_json::Value::as_str),
        Some("完整提示词")
    );
    assert_eq!(
        parsed
            .request_data
            .get("json_output")
            .and_then(serde_json::Value::as_object)
            .and_then(|output| output.get("video"))
            .and_then(serde_json::Value::as_object)
            .and_then(|video| video.get("url"))
            .and_then(serde_json::Value::as_str),
        Some("https://v3.fal.media/files/output.mp4")
    );
    assert_eq!(parsed.input_assets.len(), 1);
    assert_eq!(parsed.output_assets.len(), 1);
}

#[test]
fn read_import_json_file_reads_utf8_content() {
    let temp = TestDir::new("read-json-utf8");
    let file_path = temp.path.join("import.JSON");
    fs::write(&file_path, "{\"prompt\":\"完整提示词\"}").unwrap();

    let result = read_import_json_file_from_path(&file_path.to_string_lossy()).unwrap();

    assert_eq!(result.content, "{\"prompt\":\"完整提示词\"}");
}

#[test]
fn read_import_json_file_rejects_non_json_extension() {
    let temp = TestDir::new("read-json-extension");
    let file_path = temp.path.join("import.txt");
    fs::write(&file_path, "{}").unwrap();

    let error = read_import_json_file_from_path(&file_path.to_string_lossy()).unwrap_err();

    assert_eq!(error, "仅支持导入 .json 文件");
}

#[test]
fn read_import_json_file_requires_selection() {
    let error = read_import_json_file_from_path("  ").unwrap_err();

    assert_eq!(error, "未选择导入文件");
}

#[test]
fn appearance_settings_keep_external_pack_preset_id() {
    let settings = normalize_view_settings(WorkspaceViewSettingsDto {
        appearance: AppearanceSettingsDto {
            builtin_preset_id: "legacyWarm".to_string(),
            active_pack_id: "pack-one".to_string(),
            active_pack_preset_id: "yellow-panel".to_string(),
            user_overrides: AppearanceUserOverridesDto::default(),
        },
        ..WorkspaceViewSettingsDto::default()
    });

    assert_eq!(settings.appearance.builtin_preset_id, "legacyWarm");
    assert_eq!(settings.appearance.active_pack_id, "pack-one");
    assert_eq!(settings.appearance.active_pack_preset_id, "yellow-panel");
}

#[test]
fn appearance_settings_keep_hard_yellow_builtin_preset_id() {
    let settings = normalize_view_settings(WorkspaceViewSettingsDto {
        appearance: AppearanceSettingsDto {
            builtin_preset_id: "hardYellow".to_string(),
            active_pack_id: String::new(),
            active_pack_preset_id: String::new(),
            user_overrides: AppearanceUserOverridesDto::default(),
        },
        ..WorkspaceViewSettingsDto::default()
    });

    assert_eq!(settings.appearance.builtin_preset_id, "hardYellow");
}

#[test]
fn favorite_colors_normalize_fixed_hex_values() {
    let settings = normalize_view_settings(WorkspaceViewSettingsDto {
        favorite_colors: vec![
            " #ABC ".to_string(),
            "#aabbcc".to_string(),
            "blue".to_string(),
            "#123456".to_string(),
        ],
        ..WorkspaceViewSettingsDto::default()
    });

    assert_eq!(settings.favorite_colors, vec!["#aabbcc", "#123456"]);
}

#[test]
fn entity_icon_colors_normalize_to_auto_or_custom() {
    let legacy = normalize_entity_icon_color(Some(EntityIconColorDto {
        mode: "preset".to_string(),
        value: Some("amber".to_string()),
    }))
    .unwrap();
    let semantic = normalize_entity_icon_color(Some(EntityIconColorDto {
        mode: "preset".to_string(),
        value: Some("folder".to_string()),
    }))
    .unwrap();

    assert_eq!(legacy.mode, "custom");
    assert_eq!(legacy.value, Some("#e98a31".to_string()));
    assert_eq!(semantic.mode, "auto");
    assert_eq!(semantic.value, None);
}

#[test]
fn import_ui_pack_installs_valid_package() {
    let temp = TestDir::new("ui-pack-import");
    let package_path = temp.path.join("theme.actrl-ui");
    write_test_zip(
        &package_path,
        &[
            (
                "manifest.json",
                br#"{"type":"actrl-ui-pack","schemaVersion":2,"id":"pack-one","name":"Pack One","version":"1.0.0","author":"Author","preview":"preview.png","defaultPresetId":"warm","compatibility":{"appearanceSpec":"2"}}"#,
            ),
            ("tokens.json", br#"{"color":"red"}"#),
            ("states.json", br#"{"hover":{"fill":"accentSoft"}}"#),
            ("motion.json", br#"{"duration":"fast"}"#),
            ("patterns.json", br#"{"app":{"kind":"solid","base":"background"}}"#),
            ("presets.json", br#"{"defaultPresetId":"warm","presets":[{"id":"warm"}]}"#),
            ("preview.png", b"png"),
        ],
    );

    let result =
        import_ui_pack_from_path(&temp.context().data_dir, &package_path.to_string_lossy())
            .unwrap();

    assert_eq!(result.summary.pack_id, "pack-one");
    assert_eq!(result.summary.schema_version, 2);
    assert_eq!(result.summary.name, "Pack One");
    assert_eq!(result.summary.version, "1.0.0");
    assert_eq!(result.summary.author, "Author");
    assert_eq!(result.summary.preview, "preview.png");
    assert_eq!(result.summary.default_preset_id, "warm");
    assert_eq!(result.summary.compatibility_appearance_spec, "2");
    assert_eq!(result.summary.directory_name, "pack-one");
    assert!(!result.summary.installed_at.is_empty());
    assert!(temp
        .context()
        .data_dir
        .join(PORTABLE_UI_PACKS_FOLDER)
        .join("pack-one")
        .join("manifest.json")
        .is_file());

    let packs = list_ui_packs_from_data_dir(&temp.context().data_dir).unwrap();
    assert_eq!(packs.len(), 1);
    assert_eq!(packs[0].pack_id, "pack-one");
    assert_eq!(packs[0].schema_version, 2);
    assert_eq!(packs[0].default_preset_id, "warm");

    let file = read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "tokens.json")
        .unwrap();
    assert_eq!(file.content, "{\"color\":\"red\"}");
    assert!(
        read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "states.json")
            .is_ok()
    );
    assert!(
        read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "motion.json")
            .is_ok()
    );
    assert!(
        read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "patterns.json")
            .is_ok()
    );
    assert!(
        read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "presets.json")
            .is_ok()
    );
    assert!(
        read_ui_pack_file_from_data_dir(&temp.context().data_dir, "pack-one", "style.css").is_err()
    );
}

#[test]
fn import_ui_pack_rejects_path_traversal() {
    let temp = TestDir::new("ui-pack-traversal");
    let package_path = temp.path.join("theme.actrl-ui");
    write_test_zip(
        &package_path,
        &[
            (
                "manifest.json",
                br#"{"type":"actrl-ui-pack","schemaVersion":1,"id":"pack-one"}"#,
            ),
            ("../escape.json", b"{}"),
        ],
    );

    let error = import_ui_pack_from_path(&temp.context().data_dir, &package_path.to_string_lossy())
        .unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
    assert!(!temp.path.join("escape.json").exists());
}

#[test]
fn remove_ui_pack_deletes_installed_directory() {
    let temp = TestDir::new("ui-pack-remove");
    let package_path = temp.path.join("theme.actrl-ui");
    write_test_zip(
        &package_path,
        &[(
            "manifest.json",
            br#"{"type":"actrl-ui-pack","schemaVersion":1,"id":"pack-one"}"#,
        )],
    );
    import_ui_pack_from_path(&temp.context().data_dir, &package_path.to_string_lossy()).unwrap();

    remove_ui_pack_from_data_dir(&temp.context().data_dir, "pack-one").unwrap();

    assert!(!temp
        .context()
        .data_dir
        .join(PORTABLE_UI_PACKS_FOLDER)
        .join("pack-one")
        .exists());
}

#[test]
fn package_relative_path_rejects_traversal() {
    assert!(safe_package_relative_path("inputs/source.png").is_ok());
    assert!(safe_package_relative_path("../source.png").is_err());
    assert!(safe_package_relative_path("inputs/../source.png").is_err());
}

#[test]
fn package_item_id_rejects_path_components() {
    assert!(is_safe_package_item_id("record-1"));
    assert!(!is_safe_package_item_id(""));
    assert!(!is_safe_package_item_id(" record-1"));
    assert!(!is_safe_package_item_id("record 1"));
    assert!(!is_safe_package_item_id("../record-1"));
    assert!(!is_safe_package_item_id("nested/record-1"));
    assert!(!is_safe_package_item_id("nested\\record-1"));
    assert!(!is_safe_package_item_id("C:record-1"));
}

#[test]
fn workspace_item_dir_rejects_unsafe_record_ids() {
    let temp = TestDir::new("workspace-item-id");
    let context = temp.context();
    let absolute = temp.path.join("record-1").to_string_lossy().into_owned();

    assert!(workspace_item_dir(&context, "record-1").is_ok());
    assert!(workspace_item_dir(&context, "").is_err());
    assert!(workspace_item_dir(&context, "  ").is_err());
    assert!(workspace_item_dir(&context, " record-1").is_err());
    assert!(workspace_item_dir(&context, "record 1").is_err());
    assert!(workspace_item_dir(&context, "../record-1").is_err());
    assert!(workspace_item_dir(&context, "nested/record-1").is_err());
    assert!(workspace_item_dir(&context, "nested\\record-1").is_err());
    assert!(workspace_item_dir(&context, &absolute).is_err());
}

#[test]
fn save_snapshot_rejects_unsafe_record_ids() {
    let temp = TestDir::new("save-unsafe-record-id");
    let context = temp.context();
    let mut record = entry_file_to_dto(test_entry_file("../escape"));
    record.title = "Unsafe".to_string();
    let snapshot = WorkspaceSnapshotDto {
        generated_at: "2024-01-01T00:00:00Z".to_string(),
        stats: WorkspaceStatsDto {
            local_storage_label: String::new(),
            expiring_soon: 0,
            unsynced_count: 0,
            pending_metadata: 0,
        },
        folders: Vec::new(),
        projects: Vec::new(),
        sessions: Vec::new(),
        records: vec![record],
        presets: Vec::new(),
    };

    let error = save_snapshot_to_disk(&context, &snapshot).unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidInput);
    assert!(!temp.path.join("escape").exists());
}

#[test]
fn read_limited_bytes_rejects_oversized_content_length() {
    let mut reader = io::Cursor::new(Vec::<u8>::new());
    let error = read_limited_bytes(&mut reader, 4, 3, &mut |_, _| {}).unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn read_limited_bytes_rejects_stream_without_content_length_over_limit() {
    let mut reader = io::Cursor::new(b"1234".to_vec());
    let error = read_limited_bytes(&mut reader, 0, 3, &mut |_, _| {}).unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn extract_zip_to_dir_rejects_too_many_files() {
    let temp = TestDir::new("zip-file-count");
    let zip_path = temp.path.join("package.actrl");
    write_test_zip(&zip_path, &[("one.txt", b"1"), ("two.txt", b"2")]);

    let error = extract_zip_to_dir_with_limits(
        &zip_path,
        &temp.path.join("out"),
        ZipExtractionLimits {
            max_files: 1,
            max_file_bytes: 10,
            max_total_bytes: 20,
        },
    )
    .unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn extract_zip_to_dir_rejects_single_file_over_limit() {
    let temp = TestDir::new("zip-single-size");
    let zip_path = temp.path.join("package.actrl");
    write_test_zip(&zip_path, &[("one.txt", b"1234")]);

    let error = extract_zip_to_dir_with_limits(
        &zip_path,
        &temp.path.join("out"),
        ZipExtractionLimits {
            max_files: 2,
            max_file_bytes: 3,
            max_total_bytes: 20,
        },
    )
    .unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn extract_zip_to_dir_rejects_total_uncompressed_size_over_limit() {
    let temp = TestDir::new("zip-total-size");
    let zip_path = temp.path.join("package.actrl");
    write_test_zip(&zip_path, &[("one.txt", b"123"), ("two.txt", b"123")]);

    let error = extract_zip_to_dir_with_limits(
        &zip_path,
        &temp.path.join("out"),
        ZipExtractionLimits {
            max_files: 2,
            max_file_bytes: 10,
            max_total_bytes: 5,
        },
    )
    .unwrap_err();

    assert_eq!(error.kind(), io::ErrorKind::InvalidData);
}

#[test]
fn entry_file_to_import_draft_uses_package_asset_file_sources() {
    let temp = TestDir::new("package-draft-assets");
    let item_dir = temp.path.join("items").join("record-1");
    let output_dir = item_dir.join("outputs");
    fs::create_dir_all(&output_dir).unwrap();
    fs::write(output_dir.join("source.png"), b"image").unwrap();

    let mut entry = test_entry_file("record-1");
    entry.title = "Imported title".to_string();
    entry.icon = "sparkles".to_string();
    entry.builtin.model = "fal-ai/demo".to_string();
    entry.outputs = vec![EntryAssetFile {
        id: "asset-1".to_string(),
        name: "source.png".to_string(),
        kind: "image".to_string(),
        role: "output".to_string(),
        source: "https://example.com/source.png".to_string(),
        original_source: String::new(),
        status: "imported".to_string(),
        path: "outputs/source.png".to_string(),
        origin: "generated".to_string(),
        storage: "internal".to_string(),
        original_file_name: "source.png".to_string(),
        size_label: "5 B".to_string(),
        mime_type: Some("image/png".to_string()),
        size_bytes: Some(5),
        duration: None,
        resolution: None,
        checksum: None,
        embedded_text: None,
    }];

    let draft = entry_file_to_import_draft(entry, &item_dir).unwrap();

    assert_eq!(draft.title, "Imported title");
    assert_eq!(draft.icon, "sparkles");
    assert_eq!(draft.model, "fal-ai/demo");
    assert_eq!(draft.result_assets.len(), 1);
    assert_eq!(
        draft.result_assets[0].original_source.as_deref(),
        Some("https://example.com/source.png")
    );
    assert_eq!(draft.result_assets[0].source_type, "url");
    assert!(draft.result_assets[0]
        .local_source_path
        .as_deref()
        .is_some_and(
            |path| path.ends_with("outputs\\source.png") || path.ends_with("outputs/source.png")
        ));
}

#[test]
fn actrl_package_payload_round_trip_preserves_manifest_context_and_draft_fields() {
    let temp = TestDir::new("actrl-round-trip");
    let context = temp.context();
    let source_path = temp.path.join("source.png");
    fs::write(&source_path, b"image").unwrap();

    let mut record = entry_file_to_dto(test_entry_file("record-1"));
    record.session_id = "collection-1".to_string();
    record.title = "Round Trip Record".to_string();
    record.icon = Some("sparkles".to_string());
    record.model = "fal-ai/demo".to_string();
    record.prompt = "Prompt A".to_string();
    record.request_id = "req-1".to_string();
    record.duration = "5s".to_string();
    record.starred_at = Some("2024-01-02T00:00:00Z".to_string());
    record.outputs = vec![AssetAttachmentDto {
        id: "output-1".to_string(),
        name: "source.png".to_string(),
        kind: "image".to_string(),
        role: "output".to_string(),
        source: source_path.to_string_lossy().into_owned(),
        original_source: Some("https://example.com/source.png".to_string()),
        status: "ready".to_string(),
        size: Some("5 B".to_string()),
        duration: None,
        resolution: None,
        mime_type: Some("image/png".to_string()),
        size_bytes: Some(5),
        origin: Some("generated".to_string()),
        storage: Some("internal".to_string()),
        relative_path: None,
        original_file_name: Some("source.png".to_string()),
        checksum: Some("abc123".to_string()),
        embedded_text: None,
        embedded_base64: None,
        embedded_data_base64: None,
    }];
    record.extra_fields = vec![RecordFieldDto {
        id: Some("field-client".to_string()),
        key: Some("client".to_string()),
        field_type: Some("text".to_string()),
        order: Some(30),
        label: "Client".to_string(),
        value: "Client A".to_string(),
        original_value: None,
        assets: Vec::new(),
        children: Vec::new(),
    }];
    record.detail_layout = vec![DetailLayoutItemDto {
        id: "field:field-client".to_string(),
        kind: "field".to_string(),
        target_id: Some("field-client".to_string()),
        order: 10,
    }];

    let snapshot = WorkspaceSnapshotDto {
        generated_at: "2024-01-01T00:00:00Z".to_string(),
        stats: WorkspaceStatsDto {
            local_storage_label: String::new(),
            expiring_soon: 0,
            unsynced_count: 0,
            pending_metadata: 0,
        },
        folders: vec![
            FolderNodeDto {
                id: "folder-root".to_string(),
                name: "Root".to_string(),
                icon: None,
                icon_color: None,
                parent_id: None,
                order: Some(10),
                linked_project_ids: Vec::new(),
                status: Some("active".to_string()),
            },
            FolderNodeDto {
                id: "folder-child".to_string(),
                name: "Child".to_string(),
                icon: None,
                icon_color: None,
                parent_id: Some("folder-root".to_string()),
                order: Some(20),
                linked_project_ids: vec!["bucket-1".to_string()],
                status: Some("active".to_string()),
            },
        ],
        projects: vec![WorkspaceProjectDto {
            id: "bucket-1".to_string(),
            name: "Bucket".to_string(),
            description: String::new(),
            accent: String::new(),
        }],
        sessions: vec![SessionFolderDto {
            id: "collection-1".to_string(),
            project_id: "bucket-1".to_string(),
            title: "Collection".to_string(),
            icon: None,
            icon_color: None,
            created_at: "2024-01-01T00:00:00Z".to_string(),
            order: Some(10),
            model: "Model bucket".to_string(),
            platform: String::new(),
            note: String::new(),
            status: "active".to_string(),
            previous_status: None,
        }],
        records: vec![record],
        presets: Vec::new(),
    };
    save_snapshot_to_disk(&context, &snapshot).unwrap();

    let workspace_file = read_workspace_file(&context).unwrap();
    let targets = vec![ResolvedPackageExportTarget {
        scope: "folder",
        target_id: "folder-child".to_string(),
    }];
    let export_items =
        resolve_export_package_items_for_targets(&context, &workspace_file, &targets).unwrap();
    let export_root = temp.path.join("export-root");
    let item_file_total = export_items
        .iter()
        .map(|item| count_files_recursive(&item.item_dir))
        .try_fold(0usize, |total, count| count.map(|value| total + value))
        .unwrap();
    let mut copied_files = 0usize;
    for item in &export_items {
        copy_dir_recursive_with_progress(
            &item.item_dir,
            &export_root.join("items").join(&item.entry_file.item_id),
            item_file_total,
            &mut copied_files,
            &mut |_, _| {},
        )
        .unwrap();
    }
    let entries = export_items
        .iter()
        .map(|item| item.entry_file.clone())
        .collect::<Vec<_>>();
    let manifest = build_export_manifest_for_scope(
        &workspace_file,
        "folder",
        "folder-child",
        &targets,
        &entries,
    );
    write_toml_file(&export_root.join("manifest.toml"), &manifest).unwrap();

    let package_path = temp.path.join("roundtrip.actrl");
    let zip_file_total = count_files_recursive(&export_root).unwrap();
    zip_directory_to_file_with_progress(
        &export_root,
        &package_path,
        zip_file_total,
        &mut |_, _| {},
    )
    .unwrap();

    let import_root = temp.path.join("import-root");
    extract_zip_to_dir(&package_path, &import_root).unwrap();
    let imported_manifest = read_export_manifest(&import_root).unwrap();

    assert_eq!(imported_manifest.scope, "folder");
    assert_eq!(imported_manifest.root_folder_id, "folder-child");
    assert_eq!(imported_manifest.items.len(), 1);
    assert!(imported_manifest
        .folders
        .iter()
        .any(|folder| folder.id == "folder-root" && folder.name == "Root"));
    assert!(imported_manifest
        .folders
        .iter()
        .any(|folder| folder.id == "folder-child" && folder.name == "Child"));
    assert_eq!(imported_manifest.project_buckets.len(), 1);
    assert_eq!(imported_manifest.collections.len(), 1);
    assert_eq!(
        package_manifest_item_ids(&imported_manifest, &import_root).unwrap(),
        vec!["record-1".to_string()]
    );

    let item_dir = import_root.join("items").join("record-1");
    let imported_entry = read_entry_file(&item_dir).unwrap();
    assert_eq!(
        imported_entry.starred_at.as_deref(),
        Some("2024-01-02T00:00:00Z")
    );
    let draft = entry_file_to_import_draft(imported_entry, &item_dir).unwrap();

    assert_eq!(draft.title, "Round Trip Record");
    assert_eq!(draft.icon, "sparkles");
    assert_eq!(draft.model, "fal-ai/demo");
    assert_eq!(draft.prompt, "Prompt A");
    assert_eq!(draft.import_hierarchy, vec!["Root", "Child", "Collection"]);
    assert_eq!(
        draft.detail_layout[0].target_id.as_deref(),
        Some("field-client")
    );
    assert_eq!(draft.custom_fields[0].label, "Client");
    assert_eq!(draft.custom_fields[0].value, "Client A");
    assert_eq!(draft.result_assets.len(), 1);
    assert_eq!(
        draft.result_assets[0].original_source.as_deref(),
        Some("https://example.com/source.png")
    );
    assert_eq!(draft.result_assets[0].source_type, "url");
    assert_eq!(draft.result_assets[0].checksum.as_deref(), Some("abc123"));
    assert!(draft.result_assets[0]
        .local_source_path
        .as_deref()
        .is_some_and(|path| Path::new(path).is_file()));
}

#[test]
fn detail_word_export_writes_required_docx_parts_and_metadata() {
    let temp = TestDir::new("detail-word-structure");
    let document = detail_word_test_document();
    let expected_hash = detail_word_structure_hash(&document);
    let output_path = temp.path.join("detail.docx");

    let result =
        export_detail_word_document_to_path(document, &output_path.to_string_lossy()).unwrap();

    assert_eq!(
        result.output_path,
        output_path.to_string_lossy().into_owned()
    );
    let names = zip_entry_names(&output_path);
    for name in [
        "[Content_Types].xml",
        "_rels/.rels",
        "docProps/core.xml",
        "docProps/app.xml",
        "docProps/custom.xml",
        "word/_rels/document.xml.rels",
        "word/styles.xml",
        "customXml/item1.xml",
        "word/document.xml",
    ] {
        assert!(names.iter().any(|entry_name| entry_name == name));
    }

    let metadata_xml = read_zip_entry_string(&output_path, "customXml/item1.xml");
    assert!(metadata_xml.contains("<actrlExport"));
    assert!(metadata_xml.contains("&quot;schemaVersion&quot;: 1"));
    assert!(metadata_xml.contains("&quot;exportType&quot;: &quot;project-detail&quot;"));
    assert!(metadata_xml.contains("&quot;title&quot;: &quot;Project &lt;A&gt;&quot;"));
    assert!(metadata_xml.contains(&format!(
        "&quot;structureHashSha256&quot;: &quot;{expected_hash}&quot;"
    )));
    assert!(metadata_xml.contains("&quot;requiredBlockIds&quot;: ["));
    assert!(metadata_xml.contains("&quot;id&quot;: &quot;prompt&quot;"));
    assert!(metadata_xml.contains("&quot;kind&quot;: &quot;field&quot;"));

    let custom_props = read_zip_entry_string(&output_path, "docProps/custom.xml");
    assert!(custom_props.contains("<vt:lpwstr>project-detail</vt:lpwstr>"));
    assert!(custom_props.contains("<vt:i4>1</vt:i4>"));

    let document_rels = read_zip_entry_string(&output_path, "word/_rels/document.xml.rels");
    assert!(document_rels.contains("Target=\"../customXml/item1.xml\""));

    let document_xml = read_zip_entry_string(&output_path, "word/document.xml");
    assert!(document_xml.contains("Project &lt;A&gt;"));
    assert!(document_xml.contains("w:tag w:val=\"actrl.block.summary\""));
    assert!(document_xml.contains("w:tag w:val=\"actrl.block.prompt\""));
    assert!(document_xml.contains("w:tag w:val=\"actrl.block.params\""));
    assert!(document_xml.contains("<w:br/>"));
    assert!(document_xml.contains("TableGrid"));
}

#[test]
fn detail_word_structure_hash_tracks_structure_only() {
    let document = detail_word_test_document();
    let hash = detail_word_structure_hash(&document);

    let mut changed_content = document.clone();
    changed_content.blocks[1].value = Some("Different text".to_string());
    changed_content.blocks[2].rows = vec![vec!["Duration".to_string(), "10s".to_string()]];
    assert_eq!(detail_word_structure_hash(&changed_content), hash);

    let mut changed_label = document.clone();
    changed_label.blocks[1].label = "Prompt Text".to_string();
    assert_ne!(detail_word_structure_hash(&changed_label), hash);

    let mut changed_headers = document.clone();
    changed_headers.blocks[2].headers.push("Unit".to_string());
    assert_ne!(detail_word_structure_hash(&changed_headers), hash);

    let mut changed_required_blocks = document.clone();
    changed_required_blocks
        .required_block_ids
        .push("params".to_string());
    assert_ne!(detail_word_structure_hash(&changed_required_blocks), hash);

    let mut changed_order = document.clone();
    changed_order.blocks.swap(0, 1);
    assert_ne!(detail_word_structure_hash(&changed_order), hash);
}

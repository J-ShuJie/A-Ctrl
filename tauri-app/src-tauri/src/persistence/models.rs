#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspacePersistencePayload {
    pub snapshot: Option<WorkspaceSnapshotDto>,
    pub view_settings: WorkspaceViewSettingsDto,
    pub workspace_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordPackageExportResultDto {
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageExportTargetDto {
    pub scope: String,
    pub target_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultExportDirResultDto {
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordMediaExportResultDto {
    pub output_path: String,
    pub exported_file_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailWordExportResultDto {
    pub output_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailWordExportDocumentDto {
    pub title: String,
    #[serde(default)]
    pub exported_at: String,
    #[serde(default)]
    pub required_block_ids: Vec<String>,
    #[serde(default)]
    pub blocks: Vec<DetailWordExportBlockDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailWordExportBlockDto {
    pub id: String,
    pub kind: String,
    pub label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub level: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    #[serde(default)]
    pub headers: Vec<String>,
    #[serde(default)]
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DetailWordExportMetadataFile {
    schema_version: u32,
    export_type: String,
    generator: String,
    exported_at: String,
    title: String,
    structure_hash_sha256: String,
    required_block_ids: Vec<String>,
    blocks: Vec<DetailWordExportBlockMetadataFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DetailWordExportBlockMetadataFile {
    id: String,
    kind: String,
    label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActrlPackageImportResultDto {
    pub draft: ImportedProjectDraftDto,
    #[serde(default)]
    pub drafts: Vec<ImportedProjectDraftDto>,
    pub scope: String,
    #[serde(default)]
    pub root_item_id: String,
    #[serde(default)]
    pub root_folder_id: String,
    #[serde(default)]
    pub root_collection_id: String,
    #[serde(default)]
    pub folders: Vec<FolderNodeDto>,
    #[serde(default)]
    pub project_buckets: Vec<WorkspaceProjectDto>,
    #[serde(default)]
    pub collections: Vec<SessionFolderDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportJsonFileResultDto {
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportTextFileResultDto {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiPackFileDto {
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiPackAssetUrlDto {
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiPackInstallResultDto {
    pub summary: InstalledUiPackSummaryDto,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledUiPackSummaryDto {
    pub pack_id: String,
    pub schema_version: u32,
    pub name: String,
    pub version: String,
    pub author: String,
    pub preview: String,
    pub default_preset_id: String,
    pub preset: String,
    pub compatibility_appearance_spec: String,
    pub installed_at: String,
    pub directory_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedProjectDraftDto {
    pub title: String,
    pub icon: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_color: Option<EntityIconColorDto>,
    pub created_at: String,
    pub request_id: String,
    pub prompt: String,
    pub duration: String,
    pub model: String,
    pub platform: String,
    pub generation_elapsed: String,
    pub source_account: String,
    pub json_payload: String,
    pub result_assets: Vec<ImportedAssetDraftDto>,
    pub prompt_assets: Vec<ImportedAssetDraftDto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub detail_layout: Vec<DetailLayoutItemDto>,
    pub custom_fields: Vec<ImportedCustomFieldDraftDto>,
    pub field_labels: HashMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost_usd: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost_label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runner_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auth_method: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub import_hierarchy: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DetailLayoutItemDto {
    pub id: String,
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_id: Option<String>,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedAssetDraftDto {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_source: Option<String>,
    pub source_type: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolution: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedded_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub local_source_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedCustomFieldDraftDto {
    pub id: String,
    pub label: String,
    pub value: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_value: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub assets: Vec<ImportedAssetDraftDto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<ImportedCustomFieldDraftDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteAssetImportResultDto {
    pub source: String,
    #[serde(default)]
    pub base64_data: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolution: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub local_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FalShareImportDto {
    pub source_url: String,
    pub model_path: String,
    pub initial_input: serde_json::Value,
    pub request_data: serde_json::Value,
    #[serde(default)]
    pub input_assets: Vec<FalShareAssetDto>,
    #[serde(default)]
    pub output_assets: Vec<FalShareAssetDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FalShareAssetDto {
    pub name: String,
    pub kind: String,
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bytes: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportProgressEvent {
    task_id: String,
    kind: String,
    phase: String,
    percent: f64,
    current: usize,
    total: usize,
    output_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportAssetProgressEvent {
    task_id: String,
    source: String,
    phase: String,
    percent: f64,
    current: u64,
    total: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceViewSettingsDto {
    #[serde(default = "default_folder_sort_mode")]
    pub folder_sort_mode: String,
    #[serde(default = "default_item_sort_mode")]
    pub item_sort_mode: String,
    #[serde(default = "default_app_language")]
    pub language: String,
    #[serde(default = "default_trash_auto_delete_days")]
    pub trash_auto_delete_days: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_export_directory: Option<String>,
    #[serde(default)]
    pub dialog_quick_close_enabled: bool,
    #[serde(default)]
    pub dialog_quick_close_prompted: bool,
    #[serde(default = "default_detail_outline_default_open")]
    pub detail_outline_default_open: bool,
    #[serde(default = "default_delete_confirm_enabled")]
    pub delete_confirm_enabled: bool,
    #[serde(default)]
    pub appearance: AppearanceSettingsDto,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub favorite_icons: Vec<String>,
    #[serde(default = "default_favorite_colors")]
    pub favorite_colors: Vec<String>,
}

impl Default for WorkspaceViewSettingsDto {
    fn default() -> Self {
        Self {
            folder_sort_mode: default_folder_sort_mode(),
            item_sort_mode: default_item_sort_mode(),
            language: default_app_language(),
            trash_auto_delete_days: default_trash_auto_delete_days(),
            custom_export_directory: None,
            dialog_quick_close_enabled: false,
            dialog_quick_close_prompted: false,
            detail_outline_default_open: default_detail_outline_default_open(),
            delete_confirm_enabled: default_delete_confirm_enabled(),
            appearance: AppearanceSettingsDto::default(),
            favorite_icons: default_favorite_icons(),
            favorite_colors: default_favorite_colors(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppearanceSettingsDto {
    #[serde(default = "default_appearance_builtin_preset_id")]
    pub builtin_preset_id: String,
    #[serde(default)]
    pub active_pack_id: String,
    #[serde(default)]
    pub active_pack_preset_id: String,
    #[serde(default)]
    pub user_overrides: AppearanceUserOverridesDto,
}

impl Default for AppearanceSettingsDto {
    fn default() -> Self {
        Self {
            builtin_preset_id: default_appearance_builtin_preset_id(),
            active_pack_id: String::new(),
            active_pack_preset_id: String::new(),
            user_overrides: AppearanceUserOverridesDto::default(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppearanceUserOverridesDto {
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub density: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font_scale: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub radius_scale: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntityIconColorDto {
    #[serde(default = "default_icon_color_mode")]
    pub mode: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSnapshotDto {
    pub generated_at: String,
    pub stats: WorkspaceStatsDto,
    #[serde(default)]
    pub folders: Vec<FolderNodeDto>,
    #[serde(default)]
    pub projects: Vec<WorkspaceProjectDto>,
    #[serde(default)]
    pub sessions: Vec<SessionFolderDto>,
    #[serde(default)]
    pub records: Vec<GenerationRecordDto>,
    #[serde(default)]
    pub presets: Vec<ProjectPresetDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPresetDto {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub builtin: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_default: Option<bool>,
    #[serde(default)]
    pub enabled_fields: Vec<String>,
    #[serde(default)]
    pub defaults: HashMap<String, String>,
    #[serde(default)]
    pub custom_fields: Vec<ProjectPresetCustomFieldDto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub item_layout: Vec<ProjectPresetItemLayoutDto>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPresetItemLayoutDto {
    pub id: String,
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_id: Option<String>,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPresetCustomFieldDto {
    pub id: String,
    pub label: String,
    pub value: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<ProjectPresetCustomFieldDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceStatsDto {
    pub local_storage_label: String,
    pub expiring_soon: i64,
    pub unsynced_count: i64,
    pub pending_metadata: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderNodeDto {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_color: Option<EntityIconColorDto>,
    pub parent_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
    #[serde(default)]
    pub linked_project_ids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceProjectDto {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionFolderDto {
    pub id: String,
    pub project_id: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_color: Option<EntityIconColorDto>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
    pub model: String,
    pub platform: String,
    pub note: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordPosterDto {
    pub background: String,
    pub glow: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordFieldDto {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
    pub label: String,
    pub value: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_value: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub assets: Vec<AssetAttachmentDto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<RecordFieldDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetAttachmentDto {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub role: String,
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_source: Option<String>,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolution: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mime_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub origin: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub storage: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub relative_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checksum: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedded_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedded_base64: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedded_data_base64: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationRecordDto {
    pub id: String,
    pub session_id: String,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon_color: Option<EntityIconColorDto>,
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<i64>,
    pub last_viewed_at: String,
    pub model: String,
    pub platform: String,
    pub request_id: String,
    pub prompt: String,
    pub seed: String,
    pub duration: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub generation_elapsed: Option<String>,
    pub cost_usd: f64,
    pub cost_label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runner_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auth_method: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_account: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_payload: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field_labels: Option<HashMap<String, String>>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub starred_at: Option<String>,
    pub poster: RecordPosterDto,
    #[serde(default)]
    pub inputs: Vec<AssetAttachmentDto>,
    #[serde(default)]
    pub outputs: Vec<AssetAttachmentDto>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub detail_layout: Vec<DetailLayoutItemDto>,
    #[serde(default)]
    pub form_fields: Vec<RecordFieldDto>,
    #[serde(default)]
    pub extra_fields: Vec<RecordFieldDto>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AppSettingsFile {
    schema_version: u32,
    current_workspace_path: String,
    #[serde(default)]
    recent_workspace_paths: Vec<String>,
    #[serde(default)]
    view_settings: AppViewSettingsFile,
    updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AppViewSettingsFile {
    #[serde(default = "default_folder_sort_mode")]
    folder_sort_mode: String,
    #[serde(default = "default_item_sort_mode")]
    item_sort_mode: String,
    #[serde(default = "default_app_language")]
    language: String,
    #[serde(default = "default_trash_auto_delete_days")]
    trash_auto_delete_days: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    custom_export_directory: Option<String>,
    #[serde(default)]
    dialog_quick_close_enabled: bool,
    #[serde(default)]
    dialog_quick_close_prompted: bool,
    #[serde(default = "default_detail_outline_default_open")]
    detail_outline_default_open: bool,
    #[serde(default = "default_delete_confirm_enabled")]
    delete_confirm_enabled: bool,
    #[serde(default)]
    appearance: AppearanceSettingsDto,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    favorite_icons: Vec<String>,
    #[serde(default = "default_favorite_colors")]
    favorite_colors: Vec<String>,
}

impl Default for AppViewSettingsFile {
    fn default() -> Self {
        Self {
            folder_sort_mode: default_folder_sort_mode(),
            item_sort_mode: default_item_sort_mode(),
            language: default_app_language(),
            trash_auto_delete_days: default_trash_auto_delete_days(),
            custom_export_directory: None,
            dialog_quick_close_enabled: false,
            dialog_quick_close_prompted: false,
            detail_outline_default_open: default_detail_outline_default_open(),
            delete_confirm_enabled: default_delete_confirm_enabled(),
            appearance: AppearanceSettingsDto::default(),
            favorite_icons: default_favorite_icons(),
            favorite_colors: default_favorite_colors(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WorkspaceFile {
    schema_version: u32,
    workspace_id: String,
    name: String,
    created_at: String,
    updated_at: String,
    stats: WorkspaceStatsDto,
    #[serde(default)]
    folders: Vec<FolderNodeFile>,
    #[serde(default)]
    project_buckets: Vec<WorkspaceProjectFile>,
    #[serde(default)]
    collections: Vec<SessionFolderFile>,
    #[serde(default)]
    record_ids: Option<Vec<String>>,
    #[serde(default)]
    presets: Vec<ProjectPresetDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct FolderNodeFile {
    id: String,
    name: String,
    #[serde(default)]
    icon: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    icon_color: Option<EntityIconColorDto>,
    parent_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    order: Option<i64>,
    #[serde(default)]
    linked_project_ids: Vec<String>,
    #[serde(default)]
    status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WorkspaceProjectFile {
    id: String,
    name: String,
    description: String,
    accent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SessionFolderFile {
    id: String,
    project_id: String,
    title: String,
    #[serde(default)]
    icon: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    icon_color: Option<EntityIconColorDto>,
    created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    order: Option<i64>,
    model: String,
    platform: String,
    note: String,
    status: String,
    #[serde(default)]
    previous_status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct EntryFile {
    schema_version: u32,
    item_id: String,
    title: String,
    icon: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    icon_color: Option<EntityIconColorDto>,
    status: String,
    previous_status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    starred_at: Option<String>,
    created_at: String,
    updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    order: Option<i64>,
    session_id: String,
    project_id: String,
    folder_id: String,
    collection_id: String,
    #[serde(default)]
    folder_path_snapshot: Vec<String>,
    collection_name_snapshot: String,
    builtin: BuiltinFieldsFile,
    #[serde(default)]
    builtin_labels: HashMap<String, String>,
    #[serde(default)]
    tags: Vec<String>,
    poster: RecordPosterFile,
    #[serde(default)]
    inputs: Vec<EntryAssetFile>,
    #[serde(default)]
    outputs: Vec<EntryAssetFile>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    detail_layout: Vec<DetailLayoutItemDto>,
    #[serde(default)]
    form_fields: Vec<RecordFieldFile>,
    #[serde(default)]
    custom_fields: Vec<RecordFieldFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct BuiltinFieldsFile {
    request_id: String,
    prompt: String,
    seed: String,
    duration: String,
    model: String,
    platform: String,
    generation_elapsed: String,
    source_account: String,
    cost_usd: f64,
    cost_label: String,
    status_code: String,
    endpoint: String,
    runner_id: String,
    auth_method: String,
    json_payload: String,
    notes: String,
    last_viewed_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RecordPosterFile {
    background: String,
    glow: String,
    label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RecordFieldFile {
    id: String,
    key: String,
    field_type: String,
    order: i64,
    label: String,
    value: String,
    #[serde(default)]
    original_value: String,
    #[serde(default)]
    assets: Vec<EntryAssetFile>,
    #[serde(default)]
    children: Vec<RecordFieldFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct EntryAssetFile {
    id: String,
    name: String,
    kind: String,
    role: String,
    source: String,
    #[serde(default)]
    original_source: String,
    status: String,
    path: String,
    origin: String,
    storage: String,
    original_file_name: String,
    size_label: String,
    #[serde(default)]
    mime_type: Option<String>,
    #[serde(default)]
    size_bytes: Option<u64>,
    #[serde(default)]
    duration: Option<String>,
    #[serde(default)]
    resolution: Option<String>,
    #[serde(default)]
    checksum: Option<String>,
    #[serde(default)]
    embedded_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ExportManifestFile {
    schema_version: u32,
    scope: String,
    manifest_id: String,
    created_at: String,
    source_workspace_id: String,
    source_workspace_name: String,
    root_item_id: String,
    root_folder_id: String,
    root_collection_id: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    targets: Vec<ExportManifestTargetFile>,
    #[serde(default)]
    item_ids: Vec<String>,
    #[serde(default)]
    items: Vec<ExportManifestItemFile>,
    #[serde(default)]
    folders: Vec<FolderNodeFile>,
    #[serde(default)]
    project_buckets: Vec<WorkspaceProjectFile>,
    #[serde(default)]
    collections: Vec<SessionFolderFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ExportManifestTargetFile {
    scope: String,
    target_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ExportManifestItemFile {
    item_id: String,
    #[serde(default)]
    folder_id: String,
    #[serde(default)]
    project_id: String,
    #[serde(default)]
    collection_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    order: Option<i64>,
}

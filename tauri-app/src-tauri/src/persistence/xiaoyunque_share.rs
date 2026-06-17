use std::{
    env,
    net::{TcpListener, TcpStream},
    process::{Child, Command, Stdio},
    thread,
};

const XIAOYUNQUE_BROWSER_TIMEOUT_MS: u64 = 12_000;
const XIAOYUNQUE_SHARE_API_URL: &str =
    "https://xyq.jianying.com/api/web/v1/agent/get_thread_share";
const XIAOYUNQUE_SHARE_API_TIMEOUT_SECS: u64 = 4;

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct XiaoyunquePageData {
    #[serde(default)]
    title: String,
    #[serde(default)]
    visible_text: String,
    #[serde(default)]
    images: Vec<XiaoyunquePageImage>,
    #[serde(default)]
    videos: Vec<XiaoyunquePageVideo>,
    #[serde(default)]
    resources: Vec<XiaoyunquePageResource>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct XiaoyunquePageImage {
    #[serde(default)]
    src: String,
    #[serde(default)]
    current_src: String,
    #[serde(default)]
    natural_width: u32,
    #[serde(default)]
    natural_height: u32,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct XiaoyunquePageVideo {
    #[serde(default)]
    src: String,
    #[serde(default)]
    current_src: String,
    #[serde(default)]
    duration: Option<f64>,
    #[serde(default)]
    video_width: u32,
    #[serde(default)]
    video_height: u32,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct XiaoyunquePageResource {
    #[serde(default)]
    name: String,
    #[serde(default)]
    initiator_type: String,
}

#[derive(Debug, Clone)]
struct XiaoyunqueParsedText {
    model: String,
    prompt: String,
    duration: String,
    created_at: String,
    submitted_at: String,
    result_at: String,
}

struct CdpClient {
    stream: TcpStream,
    next_id: u64,
}

struct BrowserProcess {
    child: Child,
    profile_dir: PathBuf,
}

impl Drop for BrowserProcess {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        for _ in 0..6 {
            match fs::remove_dir_all(&self.profile_dir) {
                Ok(_) => break,
                Err(_) if !self.profile_dir.exists() => break,
                Err(_) => thread::sleep(Duration::from_millis(250)),
            }
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CdpTargetInfo {
    #[serde(default, rename = "type")]
    target_type: String,
    #[serde(default)]
    web_socket_debugger_url: String,
}

#[tauri::command]
pub async fn fetch_xiaoyunque_share_import(
    app: AppHandle,
    source: String,
) -> Result<ImportedProjectDraftDto, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch_xiaoyunque_share_import_blocking(&app, source)
    })
    .await
    .map_err(|error| error.to_string())?
}

fn fetch_xiaoyunque_share_import_blocking(
    app: &AppHandle,
    source: String,
) -> Result<ImportedProjectDraftDto, String> {
    let source_url = validate_xiaoyunque_share_url(&source).map_err(to_string_error)?;
    if let Ok(Some(page_data)) = load_xiaoyunque_api_page(&source_url) {
        return Ok(build_xiaoyunque_import_draft(source_url, page_data));
    }
    let page = load_xiaoyunque_page(app, &source_url).map_err(to_string_error)?;
    Ok(build_xiaoyunque_import_draft(
        source_url,
        page.data,
    ))
}

fn validate_xiaoyunque_share_url(source: &str) -> io::Result<reqwest::Url> {
    let url = reqwest::Url::parse(source.trim()).map_err(io_other)?;
    let host = url.host_str().unwrap_or_default();
    if url.scheme() != "https" {
        return Err(io_other("xiaoyunque share URL must use https"));
    }
    if !matches!(host, "xyq.jianying.com" | "xiaoyunque.jianying.com") {
        return Err(io_other("unsupported xiaoyunque share host"));
    }
    if url.path() != "/replay" {
        return Err(io_other("xiaoyunque share URL must be a replay link"));
    }
    if url
        .query_pairs()
        .any(|(key, value)| key == "share_id" && !value.trim().is_empty())
    {
        Ok(url)
    } else {
        Err(io_other("xiaoyunque share URL is missing share_id"))
    }
}

fn load_xiaoyunque_api_page(
    source_url: &reqwest::Url,
) -> io::Result<Option<XiaoyunquePageData>> {
    let share_id = query_param(source_url, "share_id");
    if share_id.trim().is_empty() {
        return Ok(None);
    }

    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(XIAOYUNQUE_SHARE_API_TIMEOUT_SECS))
        .user_agent("Mozilla/5.0 A-Ctrl/0.1")
        .build()
        .map_err(io_other)?;
    let response = client
        .post(XIAOYUNQUE_SHARE_API_URL)
        .header(reqwest::header::REFERER, source_url.as_str())
        .header(reqwest::header::CONTENT_TYPE, "application/json")
        .body(serde_json::json!({
            "share_id": share_id,
            "scopes": ["run_list.entry_list"],
        }).to_string())
        .send()
        .map_err(io_other)?;
    if !response.status().is_success() {
        return Ok(None);
    }

    let payload = serde_json::from_str::<serde_json::Value>(&response.text().map_err(io_other)?)
        .map_err(io_other)?;
    Ok(build_xiaoyunque_page_data_from_share_payload(&payload))
}

fn build_xiaoyunque_page_data_from_share_payload(
    payload: &serde_json::Value,
) -> Option<XiaoyunquePageData> {
    if payload
        .get("ret")
        .and_then(serde_json::Value::as_str)
        .is_some_and(|value| value != "0")
    {
        return None;
    }

    let thread = payload.get("data")?.get("thread")?;
    let title = value_string(thread.get("title"));
    let thread_updated_at = thread
        .get("updated_at")
        .and_then(serde_json::Value::as_i64);

    if let Some(runs) = thread.get("run_list").and_then(serde_json::Value::as_array) {
        for run in runs {
            let Some(entries) = run.get("entry_list").and_then(serde_json::Value::as_array) else {
                continue;
            };
            let run_times = XiaoyunqueApiRunTimes {
                created_at: run.get("created_at").and_then(serde_json::Value::as_i64),
                updated_at: run.get("updated_at").and_then(serde_json::Value::as_i64),
                completed_at: run
                    .get("completed_at")
                    .and_then(serde_json::Value::as_i64)
                    .or(thread_updated_at),
            };
            if let Some(data) =
                build_xiaoyunque_page_data_from_api_entries(title.clone(), entries, run_times)
            {
                return Some(data);
            }
        }
    }

    let entries = thread.get("entry_list").and_then(serde_json::Value::as_array)?;
    build_xiaoyunque_page_data_from_api_entries(
        title,
        entries,
        XiaoyunqueApiRunTimes {
            created_at: thread
                .get("created_at")
                .and_then(serde_json::Value::as_i64),
            updated_at: thread_updated_at,
            completed_at: thread_updated_at,
        },
    )
}

struct XiaoyunqueApiRunTimes {
    created_at: Option<i64>,
    updated_at: Option<i64>,
    completed_at: Option<i64>,
}

#[derive(Default)]
struct XiaoyunqueApiFields {
    prompt: String,
    model: String,
    resolution: String,
    image_urls: Vec<String>,
    video_url: String,
    video_width: u32,
    video_height: u32,
    video_duration: Option<f64>,
    submitted_at: Option<i64>,
    result_at: Option<i64>,
}

fn build_xiaoyunque_page_data_from_api_entries(
    title: String,
    entries: &[serde_json::Value],
    run_times: XiaoyunqueApiRunTimes,
) -> Option<XiaoyunquePageData> {
    let mut fields = XiaoyunqueApiFields {
        submitted_at: run_times.created_at,
        result_at: run_times.completed_at.or(run_times.updated_at),
        ..XiaoyunqueApiFields::default()
    };

    for entry in entries {
        let entry_created_at = entry
            .get("message")
            .and_then(|message| message.get("created_at"))
            .and_then(serde_json::Value::as_i64);
        let artifact_updated_at = entry
            .get("artifact")
            .and_then(|artifact| artifact.get("updated_at"))
            .and_then(serde_json::Value::as_i64);

        for item in xiaoyunque_api_content_items(
            entry
                .get("message")
                .and_then(|message| message.get("content")),
        ) {
            apply_xiaoyunque_api_content_item(&mut fields, &item, entry_created_at, artifact_updated_at);
        }
        for item in xiaoyunque_api_content_items(
            entry
                .get("artifact")
                .and_then(|artifact| artifact.get("content")),
        ) {
            apply_xiaoyunque_api_content_item(&mut fields, &item, entry_created_at, artifact_updated_at);
        }
    }

    let model_line = xiaoyunque_api_model_line(&fields.model, &fields.resolution)?;
    let prompt = fields.prompt.trim();
    if prompt.is_empty() || fields.video_url.trim().is_empty() {
        return None;
    }

    let mut visible_lines = vec!["对话回放".to_string(), model_line, prompt.to_string()];
    if let Some(submitted_at) = fields.submitted_at.and_then(format_xiaoyunque_api_timestamp) {
        visible_lines.push(submitted_at);
    }
    if let Some(result_at) = fields.result_at.and_then(format_xiaoyunque_api_timestamp) {
        visible_lines.push(result_at);
    }

    let image_urls = dedupe_sources(fields.image_urls);
    let mut resources = image_urls
        .iter()
        .map(|source| XiaoyunquePageResource {
            name: source.clone(),
            initiator_type: "image".to_string(),
        })
        .collect::<Vec<_>>();
    resources.push(XiaoyunquePageResource {
        name: fields.video_url.clone(),
        initiator_type: "video".to_string(),
    });

    Some(XiaoyunquePageData {
        title,
        visible_text: visible_lines.join("\n"),
        images: image_urls
            .into_iter()
            .map(|source| XiaoyunquePageImage {
                src: source.clone(),
                current_src: source,
                natural_width: 0,
                natural_height: 0,
            })
            .collect(),
        videos: vec![XiaoyunquePageVideo {
            src: fields.video_url.clone(),
            current_src: fields.video_url,
            duration: fields.video_duration,
            video_width: fields.video_width,
            video_height: fields.video_height,
        }],
        resources,
    })
}

fn xiaoyunque_api_content_items(value: Option<&serde_json::Value>) -> Vec<serde_json::Value> {
    match value {
        Some(serde_json::Value::Array(items)) => items.clone(),
        Some(serde_json::Value::String(text)) => serde_json::from_str::<serde_json::Value>(text)
            .ok()
            .and_then(|value| value.as_array().cloned())
            .unwrap_or_default(),
        _ => Vec::new(),
    }
}

fn apply_xiaoyunque_api_content_item(
    fields: &mut XiaoyunqueApiFields,
    item: &serde_json::Value,
    entry_created_at: Option<i64>,
    artifact_updated_at: Option<i64>,
) {
    let sub_type = item
        .get("sub_type")
        .and_then(serde_json::Value::as_str)
        .unwrap_or_default();
    let Some(data) = parse_xiaoyunque_api_data_object(item.get("data")) else {
        return;
    };

    match sub_type {
        "biz/x_data_direct_tool_call_req" => {
            if fields.submitted_at.is_none() {
                fields.submitted_at = entry_created_at;
            }
            let Some(param) = data
                .get("param")
                .and_then(parse_xiaoyunque_api_nested_object)
            else {
                return;
            };
            fields.prompt = value_string(param.get("prompt"));
            fields.model = value_string(param.get("model"));
            fields.resolution = value_string(param.get("resolution"));
            fields.image_urls.extend(collect_xiaoyunque_api_image_urls(
                param.get("images"),
            ));
        }
        "biz/x_data_predict_info" => {
            if let Some(start) = data
                .get("generate_start_time")
                .and_then(serde_json::Value::as_i64)
            {
                fields.submitted_at = Some(start);
            }
        }
        "biz/x_data_video" => {
            if fields.result_at.is_none() {
                fields.result_at = artifact_updated_at;
            }
            if let Some(video) = data.get("video").and_then(serde_json::Value::as_object) {
                if let Some(source) = first_string_field(
                    video,
                    &["download_url", "url", "preview_url", "preview_url_v2"],
                ) {
                    fields.video_url = source;
                }
                if let Some(metadata) = video
                    .get("metadata")
                    .and_then(serde_json::Value::as_object)
                {
                    fields.video_width = number_as_u32(metadata.get("width"));
                    fields.video_height = number_as_u32(metadata.get("height"));
                    fields.video_duration = metadata
                        .get("duration_ms")
                        .and_then(serde_json::Value::as_f64)
                        .filter(|value| value.is_finite() && *value > 0.0)
                        .map(|value| value / 1000.0);
                }
                if fields.video_width == 0 {
                    fields.video_width = number_as_u32(video.get("width"));
                }
                if fields.video_height == 0 {
                    fields.video_height = number_as_u32(video.get("height"));
                }
                if fields.video_duration.is_none() {
                    fields.video_duration = video
                        .get("duration")
                        .and_then(serde_json::Value::as_f64)
                        .filter(|value| value.is_finite() && *value > 0.0);
                }
            }
        }
        _ => {}
    }
}

fn parse_xiaoyunque_api_data_object(
    value: Option<&serde_json::Value>,
) -> Option<serde_json::Map<String, serde_json::Value>> {
    parse_xiaoyunque_api_nested_object(value?)
}

fn parse_xiaoyunque_api_nested_object(
    value: &serde_json::Value,
) -> Option<serde_json::Map<String, serde_json::Value>> {
    match value {
        serde_json::Value::Object(map) => Some(map.clone()),
        serde_json::Value::String(text) => serde_json::from_str::<serde_json::Value>(text)
            .ok()
            .and_then(|value| value.as_object().cloned()),
        _ => None,
    }
}

fn collect_xiaoyunque_api_image_urls(value: Option<&serde_json::Value>) -> Vec<String> {
    value
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|item| item.get("url").and_then(serde_json::Value::as_str))
        .map(str::trim)
        .filter(|source| !source.is_empty())
        .map(ToString::to_string)
        .collect()
}

fn first_string_field(
    map: &serde_json::Map<String, serde_json::Value>,
    keys: &[&str],
) -> Option<String> {
    keys.iter()
        .find_map(|key| map.get(*key).and_then(serde_json::Value::as_str))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn number_as_u32(value: Option<&serde_json::Value>) -> u32 {
    value
        .and_then(serde_json::Value::as_u64)
        .and_then(|value| u32::try_from(value).ok())
        .unwrap_or_default()
}

fn xiaoyunque_api_model_line(model: &str, resolution: &str) -> Option<String> {
    let model = xiaoyunque_api_model_display_name(model)?;
    let resolution = xiaoyunque_api_resolution_display_name(resolution)?;
    Some(format!("{model} · {resolution}"))
}

fn xiaoyunque_api_model_display_name(model: &str) -> Option<&'static str> {
    let normalized = model
        .trim()
        .to_ascii_lowercase()
        .replace([' ', '-'], "");
    match normalized.as_str() {
        "seedance2.0_vision" | "seedance_2.0_vision" => Some("Seedance 2.0 VIP"),
        "seedance2.0_fast_vision" | "seedance_2.0_fast_vision" => {
            Some("Seedance 2.0 Fast VIP")
        }
        "seedance2.0_direct" | "seedance_2.0" => Some("Seedance 2.0"),
        "seedance2.0_fast_direct" | "seedance_2.0_fast" => {
            Some("Seedance 2.0 Fast")
        }
        "seedance1.5_direct" | "seedance_1.5" => Some("Seedance 1.5"),
        _ => None,
    }
}

fn xiaoyunque_api_resolution_display_name(resolution: &str) -> Option<&'static str> {
    match resolution.trim().to_ascii_lowercase().as_str() {
        "480p" => Some("480P"),
        "720p_lite" | "720plite" => Some("720P Lite"),
        "720p" => Some("720P"),
        "1080p" => Some("1080P"),
        _ => None,
    }
}

fn format_xiaoyunque_api_timestamp(timestamp: i64) -> Option<String> {
    let value = OffsetDateTime::from_unix_timestamp(timestamp)
        .ok()?
        .to_offset(time::UtcOffset::from_hms(8, 0, 0).ok()?);
    Some(format!(
        "{}/{}/{} {:02}:{:02}:{:02}",
        value.year(),
        u8::from(value.month()),
        value.day(),
        value.hour(),
        value.minute(),
        value.second()
    ))
}

struct XiaoyunquePageLoad {
    data: XiaoyunquePageData,
}

fn load_xiaoyunque_page(
    app: &AppHandle,
    source_url: &reqwest::Url,
) -> io::Result<XiaoyunquePageLoad> {
    let (_process, mut client) = launch_cdp_page(app)?;
    client.command(None, "Page.enable", serde_json::json!({}))?;
    client.command(None, "Runtime.enable", serde_json::json!({}))?;
    client.command(
        None,
        "Page.navigate",
        serde_json::json!({ "url": source_url.as_str() }),
    )?;

    wait_in_page(&mut client, 4_000)?;
    run_xiaoyunque_interaction_script(&mut client)?;
    let snapshot_json = evaluate_string(&mut client, XIAOYUNQUE_COLLECT_SCRIPT)?;
    let data = serde_json::from_str::<XiaoyunquePageData>(&snapshot_json).map_err(io_other)?;

    Ok(XiaoyunquePageLoad { data })
}

fn launch_cdp_page(app: &AppHandle) -> io::Result<(BrowserProcess, CdpClient)> {
    let browser = find_chromium_browser()
        .ok_or_else(|| io_other("Chromium browser executable not found"))?;
    let port = reserve_loopback_port()?;
    let profile_dir = portable_tmp_dir(app)?.join(format!(
        "xiaoyunque-browser-{}",
        compact_timestamp_for_id()
    ));
    fs::create_dir_all(&profile_dir)?;

    let mut command = Command::new(browser);
    command
        .arg("--headless=new")
        .arg("--disable-gpu")
        .arg("--no-first-run")
        .arg("--no-default-browser-check")
        .arg("--disable-extensions")
        .arg("--disable-sync")
        .arg("--mute-audio")
        .arg("--remote-debugging-address=127.0.0.1")
        .arg(format!("--remote-debugging-port={port}"))
        .arg(format!("--user-data-dir={}", profile_dir.to_string_lossy()))
        .arg("about:blank")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }

    let child = command.spawn().map_err(io_other)?;
    let websocket_url = wait_for_cdp_page_websocket(port)?;
    let client = CdpClient::connect(&websocket_url)?;

    Ok((BrowserProcess { child, profile_dir }, client))
}

fn reserve_loopback_port() -> io::Result<u16> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(io_other)?;
    let port = listener.local_addr().map_err(io_other)?.port();
    drop(listener);
    Ok(port)
}

fn wait_for_cdp_page_websocket(port: u16) -> io::Result<String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(2))
        .user_agent("A-Ctrl/0.1")
        .build()
        .map_err(io_other)?;
    let endpoint = format!("http://127.0.0.1:{port}/json");

    for _ in 0..80 {
        let response = client.get(&endpoint).send();
        if let Ok(response) = response {
            if response.status().is_success() {
                let targets = response
                    .text()
                    .ok()
                    .and_then(|text| serde_json::from_str::<Vec<CdpTargetInfo>>(&text).ok())
                    .unwrap_or_default();
                if let Some(target) = targets
                    .into_iter()
                    .find(|target| target.target_type == "page" && !target.web_socket_debugger_url.is_empty())
                {
                    return Ok(target.web_socket_debugger_url);
                }
            }
        }
        thread::sleep(Duration::from_millis(250));
    }

    Err(io_other("browser debugging target did not become available"))
}

fn read_websocket_handshake(stream: &mut TcpStream) -> io::Result<()> {
    let mut bytes = Vec::new();
    let mut buffer = [0u8; 1];
    while !bytes.ends_with(b"\r\n\r\n") {
        stream.read_exact(&mut buffer).map_err(io_other)?;
        bytes.push(buffer[0]);
        if bytes.len() > 16 * 1024 {
            return Err(io_other("websocket handshake response is too large"));
        }
    }

    let response = String::from_utf8(bytes).map_err(io_other)?;
    if response.starts_with("HTTP/1.1 101") || response.starts_with("HTTP/1.0 101") {
        Ok(())
    } else {
        Err(io_other(format!("websocket handshake failed: {response}")))
    }
}

fn write_websocket_text(stream: &mut TcpStream, text: &str) -> io::Result<()> {
    write_websocket_frame(stream, 0x1, text.as_bytes())
}

fn write_websocket_pong(stream: &mut TcpStream, payload: &[u8]) -> io::Result<()> {
    write_websocket_frame(stream, 0xA, payload)
}

fn write_websocket_frame(stream: &mut TcpStream, opcode: u8, payload: &[u8]) -> io::Result<()> {
    let mut frame = Vec::with_capacity(payload.len() + 14);
    frame.push(0x80 | (opcode & 0x0F));
    let len = payload.len();
    if len < 126 {
        frame.push(0x80 | len as u8);
    } else if len <= u16::MAX as usize {
        frame.push(0x80 | 126);
        frame.extend_from_slice(&(len as u16).to_be_bytes());
    } else {
        frame.push(0x80 | 127);
        frame.extend_from_slice(&(len as u64).to_be_bytes());
    }

    let mask = [0x41u8, 0x43, 0x54, 0x52];
    frame.extend_from_slice(&mask);
    for (index, byte) in payload.iter().enumerate() {
        frame.push(byte ^ mask[index % mask.len()]);
    }
    stream.write_all(&frame).map_err(io_other)?;
    stream.flush().map_err(io_other)
}

fn read_websocket_text(stream: &mut TcpStream) -> io::Result<String> {
    let mut message = Vec::new();
    loop {
        let mut header = [0u8; 2];
        stream.read_exact(&mut header).map_err(io_other)?;
        let fin = header[0] & 0x80 != 0;
        let opcode = header[0] & 0x0F;
        let masked = header[1] & 0x80 != 0;
        let mut len = (header[1] & 0x7F) as u64;
        if len == 126 {
            let mut extended = [0u8; 2];
            stream.read_exact(&mut extended).map_err(io_other)?;
            len = u16::from_be_bytes(extended) as u64;
        } else if len == 127 {
            let mut extended = [0u8; 8];
            stream.read_exact(&mut extended).map_err(io_other)?;
            len = u64::from_be_bytes(extended);
        }
        if len > MAX_REMOTE_ASSET_DOWNLOAD_BYTES {
            return Err(io_other("websocket message exceeds size limit"));
        }

        let mask = if masked {
            let mut mask = [0u8; 4];
            stream.read_exact(&mut mask).map_err(io_other)?;
            Some(mask)
        } else {
            None
        };
        let mut payload = vec![0u8; len as usize];
        stream.read_exact(&mut payload).map_err(io_other)?;
        if let Some(mask) = mask {
            for (index, byte) in payload.iter_mut().enumerate() {
                *byte ^= mask[index % mask.len()];
            }
        }

        match opcode {
            0x0 | 0x1 => {
                message.extend_from_slice(&payload);
                if fin {
                    return String::from_utf8(message).map_err(io_other);
                }
            }
            0x8 => return Err(io_other("websocket closed")),
            0x9 => write_websocket_pong(stream, &payload)?,
            0xA => {}
            _ => {}
        }
    }
}

impl CdpClient {
    fn connect(websocket_url: &str) -> io::Result<Self> {
        let url = reqwest::Url::parse(websocket_url).map_err(io_other)?;
        let host = url.host_str().ok_or_else(|| io_other("cdp websocket host missing"))?;
        let port = url.port().ok_or_else(|| io_other("cdp websocket port missing"))?;
        let mut stream = TcpStream::connect((host, port)).map_err(io_other)?;
        stream
            .set_read_timeout(Some(Duration::from_secs(45)))
            .map_err(io_other)?;
        stream
            .set_write_timeout(Some(Duration::from_secs(45)))
            .map_err(io_other)?;

        let path = match url.query() {
            Some(query) => format!("{}?{query}", url.path()),
            None => url.path().to_string(),
        };
        let key = "dGhlIHNhbXBsZSBub25jZQ==";
        let request = format!(
            "GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        );
        stream.write_all(request.as_bytes()).map_err(io_other)?;
        stream.flush().map_err(io_other)?;
        read_websocket_handshake(&mut stream)?;

        Ok(Self { stream, next_id: 1 })
    }

    fn command(
        &mut self,
        session_id: Option<&str>,
        method: &str,
        params: serde_json::Value,
    ) -> io::Result<serde_json::Value> {
        let id = self.next_id;
        self.next_id += 1;

        let mut message = serde_json::Map::new();
        message.insert("id".to_string(), serde_json::json!(id));
        message.insert("method".to_string(), serde_json::json!(method));
        if let Some(session_id) = session_id.filter(|value| !value.trim().is_empty()) {
            message.insert("sessionId".to_string(), serde_json::json!(session_id));
        }
        if !params.is_null() {
            message.insert("params".to_string(), params);
        }

        let text = serde_json::Value::Object(message).to_string();
        write_websocket_text(&mut self.stream, &text)?;

        loop {
            let message = self.read_message()?;
            if message
                .get("id")
                .and_then(serde_json::Value::as_u64)
                .is_some_and(|value| value == id)
            {
                if let Some(error) = message.get("error") {
                    return Err(io_other(format!("cdp command failed: {}", error)));
                }
                return Ok(message.get("result").cloned().unwrap_or(serde_json::Value::Null));
            }
        }
    }

    fn read_message(&mut self) -> io::Result<serde_json::Value> {
        loop {
            let text = read_websocket_text(&mut self.stream)?;
            if text.trim().is_empty() {
                continue;
            }
            return serde_json::from_str(&text).map_err(io_other);
        }
    }

}

fn wait_in_page(client: &mut CdpClient, millis: u64) -> io::Result<()> {
    let expression = format!("new Promise(resolve => setTimeout(() => resolve(true), {millis}))");
    let _ = client.command(
        None,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression,
            "awaitPromise": true,
            "returnByValue": true,
            "timeout": XIAOYUNQUE_BROWSER_TIMEOUT_MS
        }),
    )?;
    Ok(())
}

fn run_xiaoyunque_interaction_script(client: &mut CdpClient) -> io::Result<()> {
    let _ = client.command(
        None,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": XIAOYUNQUE_INTERACTION_SCRIPT,
            "awaitPromise": true,
            "returnByValue": true,
            "timeout": XIAOYUNQUE_BROWSER_TIMEOUT_MS
        }),
    )?;
    Ok(())
}

fn evaluate_string(client: &mut CdpClient, expression: &str) -> io::Result<String> {
    let result = client.command(
        None,
        "Runtime.evaluate",
        serde_json::json!({
            "expression": expression,
            "awaitPromise": true,
            "returnByValue": true,
            "timeout": XIAOYUNQUE_BROWSER_TIMEOUT_MS
        }),
    )?;
    if let Some(exception) = result.get("exceptionDetails") {
        return Err(io_other(format!("page script failed: {exception}")));
    }
    Ok(value_string(result.get("result").and_then(|value| value.get("value"))))
}

#[cfg(test)]
fn looks_like_video_bytes(bytes: &[u8]) -> bool {
    if bytes.len() < 12 {
        return false;
    }
    let prefix_len = bytes.len().min(64);
    let prefix = &bytes[..prefix_len];
    if prefix.starts_with(b"<!doctype")
        || prefix.starts_with(b"<!DOCTYPE")
        || prefix.starts_with(b"<html")
        || prefix.starts_with(b"<HTML")
    {
        return false;
    }
    bytes.get(4..8) == Some(b"ftyp")
        || bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3])
        || bytes.starts_with(b"OggS")
}

fn build_xiaoyunque_import_draft(
    source_url: reqwest::Url,
    page_data: XiaoyunquePageData,
) -> ImportedProjectDraftDto {
    let parsed_text = parse_xiaoyunque_visible_text(&page_data.visible_text);
    let reference_urls = collect_xiaoyunque_reference_image_urls(&page_data);
    let prompt_assets = import_xiaoyunque_reference_images(&reference_urls);
    let result_assets = import_xiaoyunque_result_assets(&page_data);
    let video_quality = extract_xiaoyunque_video_quality(&parsed_text.model)
        .or_else(|| best_page_video_meta(&page_data, None).and_then(format_video_resolution));
    let generation_elapsed =
        format_xiaoyunque_generation_elapsed(&parsed_text.submitted_at, &parsed_text.result_at);
    let custom_fields = build_xiaoyunque_custom_fields(video_quality.as_deref());
    let share_id = query_param(&source_url, "share_id");
    let thread_id = query_param(&source_url, "thread_id");
    let json_payload = serde_json::json!({
        "product": "xiaoyunque",
        "sourceUrl": source_url.as_str(),
        "shareId": share_id,
        "threadId": thread_id,
        "title": page_data.title,
        "submittedAt": parsed_text.submitted_at,
        "resultAt": parsed_text.result_at,
        "submitted_at": parsed_text.submitted_at,
        "ended_at": parsed_text.result_at,
        "generationElapsed": generation_elapsed,
        "videoQuality": video_quality,
        "visibleText": page_data.visible_text,
        "referenceImages": reference_urls,
        "videos": collect_xiaoyunque_video_urls(&page_data),
    });

    ImportedProjectDraftDto {
        title: String::new(),
        icon: String::new(),
        icon_color: None,
        created_at: parsed_text.created_at,
        request_id: share_id,
        prompt: parsed_text.prompt,
        duration: parsed_text.duration,
        model: parsed_text.model,
        platform: "小云雀".to_string(),
        generation_elapsed,
        source_account: String::new(),
        json_payload: stringify_json_value(&json_payload),
        result_assets,
        prompt_assets,
        detail_layout: Vec::new(),
        custom_fields,
        field_labels: HashMap::new(),
        cost_usd: None,
        cost_label: None,
        endpoint: Some("https://xyq.jianying.com/replay".to_string()),
        status_code: None,
        runner_id: None,
        auth_method: None,
        import_hierarchy: Vec::new(),
    }
}

fn import_xiaoyunque_reference_images(
    sources: &[String],
) -> Vec<ImportedAssetDraftDto> {
    sources
        .iter()
        .enumerate()
        .map(|(index, source)| {
            let name = format!("图片{}", index + 1);
            ImportedAssetDraftDto {
                id: format!("xiaoyunque-reference-image-{}", index + 1),
                name,
                kind: "image".to_string(),
                source: source.clone(),
                original_source: Some(source.clone()),
                source_type: "url".to_string(),
                size: None,
                size_bytes: None,
                duration: None,
                resolution: None,
                mime_type: Some(normalize_media_mime("", source, "image")),
                original_file_name: infer_file_name_from_source(source),
                checksum: None,
                embedded_text: None,
                local_source_path: None,
            }
        })
        .collect()
}

fn import_xiaoyunque_result_assets(page_data: &XiaoyunquePageData) -> Vec<ImportedAssetDraftDto> {
    collect_xiaoyunque_video_urls(page_data)
        .into_iter()
        .take(1)
        .enumerate()
        .map(|(index, source)| {
            let video_meta = best_page_video_meta(page_data, Some(&source));
            ImportedAssetDraftDto {
                id: format!("xiaoyunque-result-video-{}", index + 1),
                name: if index == 0 {
                    "Result".to_string()
                } else {
                    format!("Result{}", index + 1)
                },
                kind: "video".to_string(),
                source: source.clone(),
                original_source: Some(source.clone()),
                source_type: "url".to_string(),
                size: None,
                size_bytes: None,
                duration: video_meta.and_then(|video| format_duration_seconds(video.duration)),
                resolution: video_meta.and_then(format_video_resolution),
                mime_type: Some(normalize_media_mime("", &source, "video")),
                original_file_name: infer_file_name_from_source(&source),
                checksum: None,
                embedded_text: None,
                local_source_path: None,
            }
        })
        .collect()
}

fn collect_xiaoyunque_reference_image_urls(page_data: &XiaoyunquePageData) -> Vec<String> {
    let primary = page_data
        .resources
        .iter()
        .map(|resource| resource.name.trim())
        .filter(|source| is_xiaoyunque_reference_image_source(source))
        .map(ToString::to_string)
        .collect::<Vec<_>>();
    if !primary.is_empty() {
        return dedupe_sources(primary);
    }

    let mut fallback = Vec::new();
    for image in &page_data.images {
        let source = if !image.current_src.trim().is_empty() {
            image.current_src.trim()
        } else {
            image.src.trim()
        };
        if source.is_empty() || !is_image_source(source) {
            continue;
        }
        if image.natural_width < 80 || image.natural_height < 80 {
            continue;
        }
        fallback.push(source.to_string());
    }
    for resource in &page_data.resources {
        if resource.initiator_type.eq_ignore_ascii_case("image") && is_image_source(&resource.name) {
            fallback.push(resource.name.clone());
        }
    }
    dedupe_sources(fallback)
}

fn collect_xiaoyunque_video_urls(page_data: &XiaoyunquePageData) -> Vec<String> {
    let mut sources = Vec::new();
    for video in &page_data.videos {
        if !video.current_src.trim().is_empty() {
            sources.push(video.current_src.trim().to_string());
        } else if !video.src.trim().is_empty() {
            sources.push(video.src.trim().to_string());
        }
    }
    for resource in &page_data.resources {
        if is_video_source(&resource.name) {
            sources.push(resource.name.clone());
        }
    }
    dedupe_sources(sources)
}

fn is_xiaoyunque_reference_image_source(source: &str) -> bool {
    let lower = source.to_ascii_lowercase();
    lower.contains("everphoto-media")
        && (lower.contains("/origin/") || lower.contains("/large/") || is_image_source(source))
}

fn is_image_source(source: &str) -> bool {
    let lower = source.to_ascii_lowercase();
    (lower.starts_with("http://") || lower.starts_with("https://"))
        && (lower.contains(".png")
            || lower.contains(".jpg")
            || lower.contains(".jpeg")
            || lower.contains(".webp")
            || lower.contains(".gif")
            || lower.contains("image"))
}

fn is_video_source(source: &str) -> bool {
    let lower = source.to_ascii_lowercase();
    (lower.starts_with("http://") || lower.starts_with("https://"))
        && (lower.contains(".mp4")
            || lower.contains(".mov")
            || lower.contains(".webm")
            || lower.contains("video"))
}

fn dedupe_sources(sources: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for source in sources {
        let trimmed = source.trim();
        if trimmed.is_empty() {
            continue;
        }
        let key = trimmed
            .split_once('?')
            .map(|(base, _)| base)
            .unwrap_or(trimmed)
            .to_ascii_lowercase();
        if seen.insert(key) {
            result.push(trimmed.to_string());
        }
    }
    result
}

fn parse_xiaoyunque_visible_text(visible_text: &str) -> XiaoyunqueParsedText {
    let lines = visible_text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>();
    let share_header_lines = ["对话回放", "复制分享链接"];
    let content_lines = lines
        .iter()
        .copied()
        .filter(|line| {
            !share_header_lines.contains(line)
                && !line.starts_with("分享ID:")
                && !is_xiaoyunque_footer_line(line)
        })
        .collect::<Vec<_>>();

    let model_index = content_lines
        .iter()
        .position(|line| is_xiaoyunque_model_line(line));
    let model = model_index
        .and_then(|index| content_lines.get(index))
        .map(|line| (*line).to_string())
        .unwrap_or_default();
    let metadata_start = content_lines
        .iter()
        .enumerate()
        .skip(model_index.map(|index| index + 1).unwrap_or(0))
        .find_map(|(index, line)| {
            (is_xiaoyunque_datetime_line(line) || is_xiaoyunque_duration_line(line)).then_some(index)
        })
        .unwrap_or(content_lines.len());
    let prompt_start = model_index.map(|index| index + 1).unwrap_or(0);
    let prompt = content_lines
        .get(prompt_start..metadata_start)
        .unwrap_or(&[])
        .join("\n")
        .trim()
        .to_string();
    let duration = content_lines
        .iter()
        .find(|line| is_xiaoyunque_duration_line(line))
        .map(|line| (*line).to_string())
        .unwrap_or_default();
    let datetime_lines = content_lines
        .iter()
        .copied()
        .filter(|line| is_xiaoyunque_datetime_line(line))
        .collect::<Vec<_>>();
    let submitted_at = if datetime_lines.len() > 1 {
        datetime_lines
            .first()
            .map(|line| (*line).to_string())
            .unwrap_or_default()
    } else {
        String::new()
    };
    let result_at = datetime_lines
        .last()
        .map(|line| (*line).to_string())
        .unwrap_or_default();

    XiaoyunqueParsedText {
        model,
        prompt,
        duration,
        created_at: result_at.clone(),
        submitted_at,
        result_at,
    }
}

fn build_xiaoyunque_custom_fields(video_quality: Option<&str>) -> Vec<ImportedCustomFieldDraftDto> {
    let mut fields = Vec::new();
    push_xiaoyunque_custom_field(
        &mut fields,
        "xiaoyunque-video-quality",
        "视频清晰度",
        video_quality.unwrap_or_default(),
    );
    fields
}

fn push_xiaoyunque_custom_field(
    fields: &mut Vec<ImportedCustomFieldDraftDto>,
    id: &str,
    label: &str,
    value: &str,
) {
    let value = value.trim();
    if value.is_empty() {
        return;
    }
    fields.push(ImportedCustomFieldDraftDto {
        id: id.to_string(),
        label: label.to_string(),
        value: value.to_string(),
        original_value: None,
        assets: Vec::new(),
        children: Vec::new(),
    });
}

fn format_xiaoyunque_generation_elapsed(submitted_at: &str, result_at: &str) -> String {
    let Some(start) = xiaoyunque_datetime_seconds(submitted_at) else {
        return String::new();
    };
    let Some(end) = xiaoyunque_datetime_seconds(result_at) else {
        return String::new();
    };
    if end < start {
        return String::new();
    }
    format_xiaoyunque_elapsed_seconds((end - start) as u64)
}

fn xiaoyunque_datetime_seconds(value: &str) -> Option<i64> {
    let parts = value.trim().split_whitespace().collect::<Vec<_>>();
    if parts.len() != 2 {
        return None;
    }
    let date = parts[0];
    let time = parts[1];
    let date_parts = date
        .split('/')
        .map(|part| part.parse::<i64>().ok())
        .collect::<Option<Vec<_>>>()?;
    let time_parts = time
        .split(':')
        .map(|part| part.parse::<i64>().ok())
        .collect::<Option<Vec<_>>>()?;
    if date_parts.len() != 3 || time_parts.len() != 3 {
        return None;
    }
    if time_parts[0] > 23 || time_parts[1] > 59 || time_parts[2] > 59 {
        return None;
    }
    let days = days_from_civil(date_parts[0], date_parts[1], date_parts[2])?;
    Some(days * 86_400 + time_parts[0] * 3_600 + time_parts[1] * 60 + time_parts[2])
}

fn days_from_civil(year: i64, month: i64, day: i64) -> Option<i64> {
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let year = year - if month <= 2 { 1 } else { 0 };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let year_of_era = year - era * 400;
    let month_prime = month + if month > 2 { -3 } else { 9 };
    let day_of_year = (153 * month_prime + 2) / 5 + day - 1;
    let day_of_era =
        year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    Some(era * 146_097 + day_of_era - 719_468)
}

fn format_xiaoyunque_elapsed_seconds(seconds: u64) -> String {
    let hours = seconds / 3_600;
    let minutes = (seconds % 3_600) / 60;
    let remaining_seconds = seconds % 60;
    if hours > 0 {
        return format!("{hours}h{minutes:02}m{remaining_seconds:02}s");
    }
    if minutes > 0 {
        return format!("{minutes}m{remaining_seconds:02}s");
    }
    format!("{remaining_seconds}s")
}

fn extract_xiaoyunque_video_quality(model: &str) -> Option<String> {
    for token in model.split(|ch: char| ch.is_whitespace() || matches!(ch, '·' | '|' | ',' | ';')) {
        let normalized = token
            .trim()
            .trim_matches(|ch: char| matches!(ch, '-' | '_' | ':' | '：' | '(' | ')' | '（' | '）'));
        let lower = normalized.to_ascii_lowercase();
        if matches!(lower.as_str(), "2k" | "4k" | "8k") {
            return Some(lower.to_ascii_uppercase());
        }
        if let Some(number) = lower.strip_suffix('p') {
            if number.len() >= 3 && number.chars().all(|ch| ch.is_ascii_digit()) {
                return Some(format!("{number}P"));
            }
        }
    }
    None
}

fn is_xiaoyunque_model_line(line: &str) -> bool {
    let lower = line.to_ascii_lowercase();
    lower.starts_with("seedance") || lower.starts_with("seedream")
}

fn is_xiaoyunque_datetime_line(line: &str) -> bool {
    let parts = line.split_whitespace().collect::<Vec<_>>();
    if parts.len() != 2 {
        return false;
    }
    let date = parts[0].split('/').collect::<Vec<_>>();
    let time = parts[1].split(':').collect::<Vec<_>>();
    date.len() == 3
        && time.len() == 3
        && date.iter().all(|part| part.chars().all(|ch| ch.is_ascii_digit()))
        && time.iter().all(|part| part.chars().all(|ch| ch.is_ascii_digit()))
}

fn is_xiaoyunque_duration_line(line: &str) -> bool {
    let parts = line.split(':').collect::<Vec<_>>();
    (parts.len() == 2 || parts.len() == 3)
        && parts
            .iter()
            .all(|part| !part.is_empty() && part.chars().all(|ch| ch.is_ascii_digit()))
}

fn is_xiaoyunque_footer_line(line: &str) -> bool {
    line.contains("粤公网安备")
        || line.contains("粤ICP备")
        || line.contains("深圳市脸萌科技有限公司")
        || line.contains("营业执照")
        || line.contains("算法及模型备案")
}

fn best_page_video_meta<'a>(
    page_data: &'a XiaoyunquePageData,
    source: Option<&str>,
) -> Option<&'a XiaoyunquePageVideo> {
    let source = source.unwrap_or_default();
    page_data
        .videos
        .iter()
        .find(|video| {
            !source.is_empty()
                && (video.current_src.trim() == source || video.src.trim() == source)
        })
        .or_else(|| page_data.videos.iter().find(|video| video.video_width > 0))
        .or_else(|| page_data.videos.first())
}

fn format_video_resolution(video: &XiaoyunquePageVideo) -> Option<String> {
    (video.video_width > 0 && video.video_height > 0)
        .then(|| format!("{}x{}", video.video_width, video.video_height))
}

fn format_duration_seconds(duration: Option<f64>) -> Option<String> {
    let duration = duration?;
    if !duration.is_finite() || duration <= 0.0 {
        return None;
    }
    if (duration - duration.round()).abs() < 0.05 {
        Some(format!("{}s", duration.round() as u64))
    } else {
        Some(format!("{duration:.1}s"))
    }
}

fn query_param(url: &reqwest::Url, key: &str) -> String {
    url.query_pairs()
        .find_map(|(candidate, value)| (candidate == key).then(|| value.into_owned()))
        .unwrap_or_default()
}

fn value_string(value: Option<&serde_json::Value>) -> String {
    value
        .and_then(serde_json::Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn stringify_json_value(value: &serde_json::Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_else(|_| value.to_string())
}

fn normalize_media_mime(mime_type: &str, source: &str, fallback_kind: &str) -> String {
    let normalized = normalize_content_type(mime_type).unwrap_or_default();
    if !normalized.is_empty() {
        return normalized;
    }

    let lower = source.to_ascii_lowercase();
    if lower.contains(".png") {
        "image/png".to_string()
    } else if lower.contains(".jpg") || lower.contains(".jpeg") {
        "image/jpeg".to_string()
    } else if lower.contains(".webp") {
        "image/webp".to_string()
    } else if lower.contains(".gif") {
        "image/gif".to_string()
    } else if lower.contains(".mp4") {
        "video/mp4".to_string()
    } else if fallback_kind == "image" {
        "image/png".to_string()
    } else {
        "video/mp4".to_string()
    }
}

fn find_chromium_browser() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if cfg!(windows) {
        for key in ["PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"] {
            if let Some(root) = env::var_os(key) {
                let root = PathBuf::from(root);
                candidates.push(root.join("Microsoft/Edge/Application/msedge.exe"));
                candidates.push(root.join("Google/Chrome/Application/chrome.exe"));
            }
        }
        candidates.push(PathBuf::from(
            "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        ));
        candidates.push(PathBuf::from(
            "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
        ));
        candidates.push(PathBuf::from("C:/Program Files/Google/Chrome/Application/chrome.exe"));
    }

    for candidate in candidates {
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    for name in [
        "msedge",
        "microsoft-edge",
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
    ] {
        if let Some(path) = executable_from_path(name) {
            return Some(path);
        }
    }
    None
}

fn executable_from_path(name: &str) -> Option<PathBuf> {
    let path_var = env::var_os("PATH")?;
    for dir in env::split_paths(&path_var) {
        let candidate = dir.join(name);
        if candidate.is_file() {
            return Some(candidate);
        }
        if cfg!(windows) {
            let candidate = dir.join(format!("{name}.exe"));
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

const XIAOYUNQUE_INTERACTION_SCRIPT: &str = r#"(async () => {
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  window.scrollTo(0, 0);
  await wait(1200);
  const videos = Array.from(document.querySelectorAll('video'));
  for (const video of videos) {
    try { video.muted = true; } catch {}
    try { video.preload = 'auto'; } catch {}
    try { video.currentTime = 0; } catch {}
    try { await video.play(); } catch {}
  }
  window.scrollTo(0, document.body.scrollHeight);
  await wait(1800);
  window.scrollTo(0, 0);
  await wait(1200);
  return true;
})()"#;

const XIAOYUNQUE_COLLECT_SCRIPT: &str = r#"(() => {
  const clean = (value) => typeof value === 'string' ? value.trim() : '';
  const images = Array.from(document.images || []).map((image) => ({
    src: clean(image.src),
    currentSrc: clean(image.currentSrc || image.src),
    naturalWidth: Number(image.naturalWidth || 0),
    naturalHeight: Number(image.naturalHeight || 0)
  }));
  const videos = Array.from(document.querySelectorAll('video')).map((video) => ({
    src: clean(video.src),
    currentSrc: clean(video.currentSrc || video.src),
    duration: Number.isFinite(video.duration) ? video.duration : null,
    videoWidth: Number(video.videoWidth || 0),
    videoHeight: Number(video.videoHeight || 0)
  }));
  const resources = performance.getEntriesByType('resource').map((entry) => ({
    name: clean(entry.name),
    initiatorType: clean(entry.initiatorType)
  }));
  return JSON.stringify({
    title: clean(document.title),
    visibleText: clean(document.body ? document.body.innerText : ''),
    images,
    videos,
    resources
  });
})()"#;

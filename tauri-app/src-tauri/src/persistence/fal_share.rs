fn validate_fal_share_url(source: &str) -> io::Result<reqwest::Url> {
    let trimmed = source.trim();
    if trimmed.is_empty() {
        return Err(io_other("share URL is required"));
    }

    let url = reqwest::Url::parse(trimmed).map_err(io_other)?;
    if url.scheme() != "https" {
        return Err(io_other("share URL must use https"));
    }

    let host = url
        .host_str()
        .unwrap_or_default()
        .trim_start_matches("www.");
    if host != "fal.ai" {
        return Err(io_other("share URL must point to fal.ai"));
    }

    let segments = url
        .path_segments()
        .map(|items| items.collect::<Vec<_>>())
        .unwrap_or_default();
    if segments.first().copied() != Some("models") {
        return Err(io_other("share URL must point to a fal model page"));
    }

    let has_share = url
        .query_pairs()
        .any(|(key, value)| key == "share" && !value.trim().is_empty());
    if !has_share {
        return Err(io_other("share URL must contain a share parameter"));
    }

    Ok(url)
}

fn parse_fal_share_html(html: &str, source_url: &reqwest::Url) -> io::Result<FalShareImportDto> {
    let chunks = extract_next_flight_chunks(html);
    let text_refs = collect_next_flight_text_refs(&chunks);
    let chunk = chunks
        .into_iter()
        .find(|item| item.contains("\"initialInput\":") && item.contains("\"requestData\":"))
        .ok_or_else(|| io_other("fal share payload not found"))?;
    let mut initial_input = extract_json_value_from_chunk(&chunk, "\"initialInput\":")?;
    let mut request_data = extract_json_value_from_chunk(&chunk, "\"requestData\":")?;
    resolve_next_flight_text_refs_in_value(&mut initial_input, &text_refs);
    resolve_next_flight_text_refs_in_value(&mut request_data, &text_refs);
    inline_referenced_json_input(&mut request_data, &initial_input);
    let json_output = request_data
        .get("json_output")
        .cloned()
        .unwrap_or(serde_json::Value::Null);

    Ok(FalShareImportDto {
        source_url: source_url.as_str().to_string(),
        model_path: fal_model_path_from_url(source_url),
        input_assets: collect_fal_share_assets(&initial_input),
        output_assets: collect_fal_share_assets(&json_output),
        initial_input,
        request_data,
    })
}

fn collect_next_flight_text_refs(chunks: &[String]) -> HashMap<String, String> {
    let mut refs = HashMap::new();
    let mut index = 0usize;

    while index < chunks.len() {
        let Some((id, expected_bytes, initial_text)) =
            parse_next_flight_text_header(&chunks[index])
        else {
            index += 1;
            continue;
        };

        let mut text = initial_text.to_string();
        let mut collected_bytes = initial_text.as_bytes().len();
        let mut next_index = index + 1;

        while next_index < chunks.len() && collected_bytes < expected_bytes {
            let next_chunk = &chunks[next_index];
            text.push_str(next_chunk);
            collected_bytes += next_chunk.as_bytes().len();
            next_index += 1;
        }

        if let Some(trimmed) = truncate_utf8_to_bytes(&text, expected_bytes) {
            refs.insert(id, trimmed.to_string());
        } else {
            refs.insert(id, text);
        }

        index = next_index;
    }

    refs
}

fn parse_next_flight_text_header(chunk: &str) -> Option<(String, usize, &str)> {
    let (id, remainder) = chunk.split_once(":T")?;
    if id.is_empty() || !id.chars().all(|character| character.is_ascii_hexdigit()) {
        return None;
    }

    let (byte_len, initial_text) = remainder.split_once(',')?;
    if byte_len.is_empty()
        || !byte_len
            .chars()
            .all(|character| character.is_ascii_hexdigit())
    {
        return None;
    }

    usize::from_str_radix(byte_len, 16)
        .ok()
        .map(|expected| (id.to_ascii_lowercase(), expected, initial_text))
}

fn truncate_utf8_to_bytes(value: &str, max_bytes: usize) -> Option<&str> {
    if value.as_bytes().len() <= max_bytes {
        return Some(value);
    }

    if !value.is_char_boundary(max_bytes) {
        return None;
    }

    value.get(..max_bytes)
}

fn resolve_next_flight_text_refs_in_value(
    value: &mut serde_json::Value,
    text_refs: &HashMap<String, String>,
) {
    match value {
        serde_json::Value::String(text) => {
            if let Some(reference_id) = parse_next_flight_value_reference(text) {
                if let Some(resolved) = text_refs.get(reference_id) {
                    *text = resolved.clone();
                }
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                resolve_next_flight_text_refs_in_value(item, text_refs);
            }
        }
        serde_json::Value::Object(map) => {
            for nested in map.values_mut() {
                resolve_next_flight_text_refs_in_value(nested, text_refs);
            }
        }
        _ => {}
    }
}

fn parse_next_flight_value_reference(value: &str) -> Option<&str> {
    let remainder = value.strip_prefix('$')?;
    let reference_len = remainder
        .chars()
        .take_while(|character| character.is_ascii_hexdigit())
        .count();
    if reference_len == 0 {
        return None;
    }

    remainder.get(..reference_len)
}

fn inline_referenced_json_input(
    request_data: &mut serde_json::Value,
    initial_input: &serde_json::Value,
) {
    let Some(map) = request_data.as_object_mut() else {
        return;
    };

    let Some(current) = map.get("json_input") else {
        return;
    };

    let should_inline =
        matches!(current, serde_json::Value::String(value) if value.starts_with('$'));
    if should_inline {
        map.insert("json_input".to_string(), initial_input.clone());
    }
}

fn extract_next_flight_chunks(html: &str) -> Vec<String> {
    let mut chunks = Vec::new();
    let marker = "self.__next_f.push([";
    let bytes = html.as_bytes();
    let mut search_from = 0usize;

    while let Some(relative) = html[search_from..].find(marker) {
        let mut index = search_from + relative + marker.len();
        while index < bytes.len() && bytes[index] != b'"' {
            index += 1;
        }
        if index >= bytes.len() {
            break;
        }

        let string_start = index + 1;
        let mut escaped = false;
        index = string_start;

        while index < bytes.len() {
            let byte = bytes[index];
            if escaped {
                escaped = false;
                index += 1;
                continue;
            }

            if byte == b'\\' {
                escaped = true;
                index += 1;
                continue;
            }

            if byte == b'"' {
                break;
            }

            index += 1;
        }

        if index >= bytes.len() {
            break;
        }

        let raw = &html[string_start..index];
        if let Ok(decoded) = decode_js_string_literal(raw) {
            chunks.push(decoded);
        }

        search_from = index + 1;
    }

    chunks
}

fn decode_js_string_literal(value: &str) -> io::Result<String> {
    serde_json::from_str::<String>(&format!("\"{value}\"")).map_err(io_other)
}

fn extract_json_value_from_chunk(chunk: &str, key: &str) -> io::Result<serde_json::Value> {
    let start = chunk
        .find(key)
        .map(|index| index + key.len())
        .ok_or_else(|| io_other(format!("missing {key}")))?;
    let raw = take_json_value(&chunk[start..]).ok_or_else(|| io_other("invalid JSON payload"))?;
    serde_json::from_str(raw).map_err(io_other)
}

fn take_json_value(source: &str) -> Option<&str> {
    let start = source.find(|char: char| !char.is_whitespace())?;
    let bytes = source.as_bytes();
    let first = *bytes.get(start)?;

    let end = if first == b'{' {
        find_matching_json_delimiter(&source[start..], b'{', b'}')? + start + 1
    } else if first == b'[' {
        find_matching_json_delimiter(&source[start..], b'[', b']')? + start + 1
    } else if first == b'"' {
        find_json_string_end(&source[start..])? + start + 1
    } else {
        let remainder = &source[start..];
        let relative_end = remainder
            .find(|char: char| matches!(char, ',' | '}' | ']'))
            .unwrap_or(remainder.len());
        start + relative_end
    };

    Some(&source[start..end])
}

fn find_matching_json_delimiter(source: &str, open: u8, close: u8) -> Option<usize> {
    let bytes = source.as_bytes();
    let mut depth = 0usize;
    let mut in_string = false;
    let mut escaped = false;

    for (index, byte) in bytes.iter().copied().enumerate() {
        if in_string {
            if escaped {
                escaped = false;
                continue;
            }

            if byte == b'\\' {
                escaped = true;
                continue;
            }

            if byte == b'"' {
                in_string = false;
            }
            continue;
        }

        if byte == b'"' {
            in_string = true;
            continue;
        }

        if byte == open {
            depth += 1;
            continue;
        }

        if byte == close {
            depth = depth.checked_sub(1)?;
            if depth == 0 {
                return Some(index);
            }
        }
    }

    None
}

fn find_json_string_end(source: &str) -> Option<usize> {
    let bytes = source.as_bytes();
    if bytes.first().copied()? != b'"' {
        return None;
    }

    let mut escaped = false;
    for (index, byte) in bytes.iter().copied().enumerate().skip(1) {
        if escaped {
            escaped = false;
            continue;
        }

        if byte == b'\\' {
            escaped = true;
            continue;
        }

        if byte == b'"' {
            return Some(index);
        }
    }

    None
}

fn fal_model_path_from_url(url: &reqwest::Url) -> String {
    url.path_segments()
        .map(|segments| segments.skip(1).collect::<Vec<_>>().join("/"))
        .unwrap_or_default()
}

fn collect_fal_share_assets(value: &serde_json::Value) -> Vec<FalShareAssetDto> {
    let mut assets = Vec::new();
    let mut seen = HashSet::new();
    let mut path = Vec::new();
    collect_fal_share_assets_recursive(value, &mut path, &mut seen, &mut assets);
    assets
}

fn collect_fal_share_assets_recursive(
    value: &serde_json::Value,
    path: &mut Vec<String>,
    seen: &mut HashSet<String>,
    assets: &mut Vec<FalShareAssetDto>,
) {
    match value {
        serde_json::Value::Object(map) => {
            if let Some(url) = map.get("url").and_then(serde_json::Value::as_str) {
                push_fal_share_asset(
                    path,
                    url,
                    map.get("content_type").and_then(serde_json::Value::as_str),
                    map.get("file_name").and_then(serde_json::Value::as_str),
                    map.get("file_size").and_then(serde_json::Value::as_u64),
                    seen,
                    assets,
                );
            }

            for (key, nested) in map {
                path.push(key.clone());
                collect_fal_share_assets_recursive(nested, path, seen, assets);
                path.pop();
            }
        }
        serde_json::Value::Array(items) => {
            for (index, nested) in items.iter().enumerate() {
                path.push((index + 1).to_string());
                collect_fal_share_assets_recursive(nested, path, seen, assets);
                path.pop();
            }
        }
        serde_json::Value::String(url) => {
            push_fal_share_asset(path, url, None, None, None, seen, assets);
        }
        _ => {}
    }
}

fn push_fal_share_asset(
    path: &[String],
    url: &str,
    mime_type: Option<&str>,
    file_name: Option<&str>,
    size_bytes: Option<u64>,
    seen: &mut HashSet<String>,
    assets: &mut Vec<FalShareAssetDto>,
) {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return;
    }

    let kind = infer_fal_share_asset_kind(path, mime_type, url);
    if kind.is_empty() || !seen.insert(url.to_string()) {
        return;
    }

    let original_file_name = file_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| infer_file_name_from_source(url));
    let name = original_file_name
        .clone()
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| fal_share_asset_name(path, kind));

    assets.push(FalShareAssetDto {
        name,
        kind: kind.to_string(),
        source: url.to_string(),
        mime_type: mime_type.map(str::to_string),
        original_file_name,
        size_bytes,
    });
}

fn infer_fal_share_asset_kind(path: &[String], mime_type: Option<&str>, url: &str) -> &'static str {
    if let Some(value) = mime_type.map(str::to_ascii_lowercase) {
        if value.starts_with("image/") {
            return "image";
        }
        if value.starts_with("video/") {
            return "video";
        }
    }

    let path_hint = path.join(".").to_ascii_lowercase();
    if path_hint.contains("image") {
        return "image";
    }
    if path_hint.contains("video") {
        return "video";
    }

    let lower = url.to_ascii_lowercase();
    if lower.ends_with(".png")
        || lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".webp")
        || lower.ends_with(".gif")
    {
        return "image";
    }
    if lower.ends_with(".mp4")
        || lower.ends_with(".mov")
        || lower.ends_with(".webm")
        || lower.ends_with(".mkv")
    {
        return "video";
    }

    ""
}

fn fal_share_asset_name(path: &[String], kind: &str) -> String {
    let label = path
        .iter()
        .filter(|item| item.as_str() != "url")
        .map(|item| item.replace(['[', ']'], ""))
        .filter(|item| !item.trim().is_empty())
        .collect::<Vec<_>>()
        .join("_");

    if label.trim().is_empty() {
        kind.to_string()
    } else {
        label
    }
}

fn parse_content_disposition_filename(header: &str) -> Option<String> {
    for part in header.split(';') {
        let trimmed = part.trim();
        if let Some(value) = trimmed.strip_prefix("filename*=") {
            let value = value.trim_matches('"');
            let decoded = value
                .split_once("''")
                .map(|(_, encoded)| percent_decode_lossy(encoded))
                .unwrap_or_else(|| percent_decode_lossy(value));
            let sanitized = sanitize_file_name(&decoded);
            if !sanitized.trim().is_empty() {
                return Some(sanitized);
            }
        }

        if let Some(value) = trimmed.strip_prefix("filename=") {
            let decoded = percent_decode_lossy(value.trim().trim_matches('"'));
            let sanitized = sanitize_file_name(&decoded);
            if !sanitized.trim().is_empty() {
                return Some(sanitized);
            }
        }
    }

    None
}

fn normalize_content_type(value: &str) -> Option<String> {
    let normalized = value
        .split(';')
        .next()
        .map(str::trim)
        .unwrap_or_default()
        .to_ascii_lowercase();
    if normalized.is_empty() {
        None
    } else {
        Some(normalized)
    }
}

fn infer_file_name_from_source(source: &str) -> Option<String> {
    let url = reqwest::Url::parse(source).ok()?;
    let file_name = url
        .path_segments()
        .and_then(|segments| segments.filter(|segment| !segment.is_empty()).next_back())?;
    let decoded = percent_decode_lossy(file_name);
    let sanitized = sanitize_file_name(&decoded);
    if sanitized.trim().is_empty() {
        None
    } else {
        Some(sanitized)
    }
}

fn infer_mime_type(bytes: &[u8]) -> Option<String> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some("image/png".to_string());
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("image/jpeg".to_string());
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("image/gif".to_string());
    }
    if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        return Some("image/webp".to_string());
    }
    if bytes.starts_with(b"BM") {
        return Some("image/bmp".to_string());
    }
    if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
        return Some("image/tiff".to_string());
    }
    if bytes.starts_with(b"%PDF-") {
        return Some("application/pdf".to_string());
    }
    if bytes.starts_with(b"PK\x03\x04") {
        return Some("application/zip".to_string());
    }
    None
}

fn detect_image_resolution(bytes: &[u8]) -> Option<String> {
    let (width, height) = detect_image_dimensions(bytes)?;
    Some(format!("{width}x{height}"))
}

fn detect_image_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    detect_png_dimensions(bytes)
        .or_else(|| detect_gif_dimensions(bytes))
        .or_else(|| detect_jpeg_dimensions(bytes))
        .or_else(|| detect_webp_dimensions(bytes))
        .or_else(|| detect_bmp_dimensions(bytes))
}

fn detect_png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 24 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return None;
    }

    let width = u32::from_be_bytes(bytes.get(16..20)?.try_into().ok()?);
    let height = u32::from_be_bytes(bytes.get(20..24)?.try_into().ok()?);
    Some((width, height))
}

fn detect_gif_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 10 || !(bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a")) {
        return None;
    }

    let width = u16::from_le_bytes(bytes.get(6..8)?.try_into().ok()?) as u32;
    let height = u16::from_le_bytes(bytes.get(8..10)?.try_into().ok()?) as u32;
    Some((width, height))
}

fn detect_bmp_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 26 || !bytes.starts_with(b"BM") {
        return None;
    }

    let width = i32::from_le_bytes(bytes.get(18..22)?.try_into().ok()?).unsigned_abs();
    let height = i32::from_le_bytes(bytes.get(22..26)?.try_into().ok()?).unsigned_abs();
    Some((width, height))
}

fn detect_webp_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 30 || !bytes.starts_with(b"RIFF") || bytes.get(8..12) != Some(b"WEBP") {
        return None;
    }

    match bytes.get(12..16)? {
        b"VP8 " => {
            if bytes.len() < 30 {
                return None;
            }
            let width = u16::from_le_bytes(bytes.get(26..28)?.try_into().ok()?) as u32 & 0x3FFF;
            let height = u16::from_le_bytes(bytes.get(28..30)?.try_into().ok()?) as u32 & 0x3FFF;
            Some((width, height))
        }
        b"VP8L" => {
            if bytes.len() < 25 {
                return None;
            }
            let b0 = *bytes.get(21)? as u32;
            let b1 = *bytes.get(22)? as u32;
            let b2 = *bytes.get(23)? as u32;
            let b3 = *bytes.get(24)? as u32;
            let width = 1 + (b0 | ((b1 & 0x3F) << 8));
            let height = 1 + ((b1 >> 6) | (b2 << 2) | ((b3 & 0x0F) << 10));
            Some((width, height))
        }
        b"VP8X" => {
            if bytes.len() < 30 {
                return None;
            }
            let width = 1
                + (*bytes.get(24)? as u32
                    | ((*bytes.get(25)? as u32) << 8)
                    | ((*bytes.get(26)? as u32) << 16));
            let height = 1
                + (*bytes.get(27)? as u32
                    | ((*bytes.get(28)? as u32) << 8)
                    | ((*bytes.get(29)? as u32) << 16));
            Some((width, height))
        }
        _ => None,
    }
}

fn detect_jpeg_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    if bytes.len() < 4 || !bytes.starts_with(&[0xFF, 0xD8]) {
        return None;
    }

    let mut index = 2usize;
    while index + 1 < bytes.len() {
        if bytes[index] != 0xFF {
            index += 1;
            continue;
        }

        while index < bytes.len() && bytes[index] == 0xFF {
            index += 1;
        }
        if index >= bytes.len() {
            break;
        }

        let marker = bytes[index];
        index += 1;

        if marker == 0xD9 || marker == 0xDA {
            break;
        }

        if index + 1 >= bytes.len() {
            break;
        }

        let segment_length =
            u16::from_be_bytes(bytes.get(index..index + 2)?.try_into().ok()?) as usize;
        if segment_length < 2 || index + segment_length > bytes.len() {
            break;
        }

        if matches!(
            marker,
            0xC0 | 0xC1
                | 0xC2
                | 0xC3
                | 0xC5
                | 0xC6
                | 0xC7
                | 0xC9
                | 0xCA
                | 0xCB
                | 0xCD
                | 0xCE
                | 0xCF
        ) {
            if segment_length < 7 {
                return None;
            }
            let height =
                u16::from_be_bytes(bytes.get(index + 3..index + 5)?.try_into().ok()?) as u32;
            let width =
                u16::from_be_bytes(bytes.get(index + 5..index + 7)?.try_into().ok()?) as u32;
            return Some((width, height));
        }

        index += segment_length;
    }

    None
}

fn from_hex_byte(value: u8) -> Option<u8> {
    match value {
        b'0'..=b'9' => Some(value - b'0'),
        b'a'..=b'f' => Some(value - b'a' + 10),
        b'A'..=b'F' => Some(value - b'A' + 10),
        _ => None,
    }
}

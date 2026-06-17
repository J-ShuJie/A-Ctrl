fn read_import_json_file_from_path(path: &str) -> Result<ImportJsonFileResultDto, String> {
    let path = path.trim();
    if path.is_empty() {
        return Err("未选择导入文件".to_string());
    }

    let path = Path::new(path);
    if !path.exists() {
        return Err("导入文件不存在".to_string());
    }

    if !path.is_file() {
        return Err("选择的路径不是文件".to_string());
    }

    let is_json = path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("json"));
    if !is_json {
        return Err("仅支持导入 .json 文件".to_string());
    }

    let content = fs::read_to_string(path).map_err(|error| format!("读取导入文件失败：{error}"))?;
    Ok(ImportJsonFileResultDto { content })
}

fn read_import_text_file_from_path(path: &str) -> Result<ImportTextFileResultDto, String> {
    let path = path.trim();
    if path.is_empty() {
        return Err("未选择导入文件".to_string());
    }

    let path = Path::new(path);
    if !path.exists() {
        return Err("导入文件不存在".to_string());
    }

    if !path.is_file() {
        return Err("选择的路径不是文件".to_string());
    }

    let extension = path
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or_default()
        .to_lowercase();
    let content = if extension == "docx" {
        read_docx_text(path).map_err(|error| format!("读取导入文件失败：{error}"))?
    } else {
        fs::read_to_string(path).map_err(|error| format!("读取导入文件失败：{error}"))?
    };

    Ok(ImportTextFileResultDto { content })
}

fn read_docx_text(path: &Path) -> io::Result<String> {
    let file = File::open(path)?;
    let mut archive = ZipArchive::new(file).map_err(zip_to_io_error)?;
    let mut document = archive
        .by_name("word/document.xml")
        .map_err(zip_to_io_error)?;
    let mut xml = String::new();
    document.read_to_string(&mut xml)?;
    Ok(extract_docx_document_text(&xml))
}

fn extract_docx_document_text(xml: &str) -> String {
    let mut text = String::new();
    let mut index = 0usize;

    while let Some(tag_offset) = xml[index..].find("<w:t") {
        let tag_start = index + tag_offset;
        let Some(content_start_offset) = xml[tag_start..].find('>') else {
            break;
        };
        let content_start = tag_start + content_start_offset + 1;
        let Some(content_end_offset) = xml[content_start..].find("</w:t>") else {
            break;
        };
        let content_end = content_start + content_end_offset;
        text.push_str(&decode_xml_text(&xml[content_start..content_end]));
        index = content_end + "</w:t>".len();

        if let Some(next_tag_start) = xml[index..].find("<w:t") {
            let between = &xml[index..index + next_tag_start];
            if between.contains("<w:p") || between.contains("</w:p>") {
                text.push('\n');
            }
        }
    }

    normalize_imported_text(&text)
}

fn normalize_imported_text(value: &str) -> String {
    value
        .lines()
        .map(str::trim_end)
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

fn decode_xml_text(value: &str) -> String {
    let mut decoded = String::new();
    let mut rest = value;

    while let Some(entity_start) = rest.find('&') {
        decoded.push_str(&rest[..entity_start]);
        let entity_rest = &rest[entity_start + 1..];
        let Some(entity_end) = entity_rest.find(';') else {
            decoded.push('&');
            rest = entity_rest;
            continue;
        };

        let entity = &entity_rest[..entity_end];
        match entity {
            "amp" => decoded.push('&'),
            "lt" => decoded.push('<'),
            "gt" => decoded.push('>'),
            "quot" => decoded.push('"'),
            "apos" => decoded.push('\''),
            _ if entity.starts_with("#x") => {
                if let Ok(code) = u32::from_str_radix(&entity[2..], 16) {
                    if let Some(character) = char::from_u32(code) {
                        decoded.push(character);
                    }
                }
            }
            _ if entity.starts_with('#') => {
                if let Ok(code) = entity[1..].parse::<u32>() {
                    if let Some(character) = char::from_u32(code) {
                        decoded.push(character);
                    }
                }
            }
            _ => {
                decoded.push('&');
                decoded.push_str(entity);
                decoded.push(';');
            }
        }
        rest = &entity_rest[entity_end + 1..];
    }

    decoded.push_str(rest);
    decoded
}

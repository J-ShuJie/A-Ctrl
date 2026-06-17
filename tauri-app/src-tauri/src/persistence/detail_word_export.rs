const DETAIL_WORD_EXPORT_TYPE: &str = "project-detail";
const DETAIL_WORD_SCHEMA_VERSION: u32 = 1;

fn export_detail_word_document_to_path(
    document: DetailWordExportDocumentDto,
    output_path: &str,
) -> io::Result<DetailWordExportResultDto> {
    if output_path.trim().is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "output_path is required",
        ));
    }

    if document.blocks.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "document blocks are required",
        ));
    }

    let output_path_buf = PathBuf::from(output_path.trim());
    if let Some(parent) = output_path_buf.parent() {
        fs::create_dir_all(parent)?;
    }

    let exported_at = if document.exported_at.trim().is_empty() {
        now_rfc3339()
    } else {
        document.exported_at.trim().to_string()
    };
    let structure_hash = detail_word_structure_hash(&document);
    let metadata = DetailWordExportMetadataFile {
        schema_version: DETAIL_WORD_SCHEMA_VERSION,
        export_type: DETAIL_WORD_EXPORT_TYPE.to_string(),
        generator: "A-Ctrl".to_string(),
        exported_at,
        title: document.title.clone(),
        structure_hash_sha256: structure_hash,
        required_block_ids: document.required_block_ids.clone(),
        blocks: document
            .blocks
            .iter()
            .map(|block| DetailWordExportBlockMetadataFile {
                id: block.id.clone(),
                kind: block.kind.clone(),
                label: block.label.clone(),
            })
            .collect(),
    };
    let metadata_json = serde_json::to_string_pretty(&metadata)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))?;

    let file = File::create(&output_path_buf)?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    write_docx_part(&mut zip, options, "[Content_Types].xml", detail_word_content_types())?;
    write_docx_part(&mut zip, options, "_rels/.rels", detail_word_root_rels())?;
    write_docx_part(&mut zip, options, "docProps/core.xml", detail_word_core_xml(&document.title))?;
    write_docx_part(&mut zip, options, "docProps/app.xml", detail_word_app_xml())?;
    write_docx_part(&mut zip, options, "docProps/custom.xml", detail_word_custom_props_xml())?;
    write_docx_part(&mut zip, options, "word/_rels/document.xml.rels", detail_word_document_rels())?;
    write_docx_part(&mut zip, options, "word/styles.xml", detail_word_styles_xml())?;
    write_docx_part(&mut zip, options, "customXml/item1.xml", detail_word_metadata_xml(&metadata_json))?;
    write_docx_part(&mut zip, options, "word/document.xml", detail_word_document_xml(&document))?;
    zip.finish().map_err(zip_to_io_error)?;

    Ok(DetailWordExportResultDto {
        output_path: output_path_buf.to_string_lossy().into_owned(),
    })
}

fn write_docx_part(
    zip: &mut ZipWriter<File>,
    options: SimpleFileOptions,
    name: &str,
    content: String,
) -> io::Result<()> {
    zip.start_file(name, options).map_err(zip_to_io_error)?;
    zip.write_all(content.as_bytes())
}

fn detail_word_structure_hash(document: &DetailWordExportDocumentDto) -> String {
    let structure = serde_json::json!({
        "schemaVersion": DETAIL_WORD_SCHEMA_VERSION,
        "exportType": DETAIL_WORD_EXPORT_TYPE,
        "requiredBlockIds": document.required_block_ids,
        "blocks": document.blocks.iter().map(|block| {
            serde_json::json!({
                "id": block.id,
                "kind": block.kind,
                "label": block.label,
                "level": block.level,
                "headers": block.headers,
            })
        }).collect::<Vec<_>>(),
    });
    let bytes = serde_json::to_vec(&structure).unwrap_or_default();
    let digest = Sha256::digest(bytes);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn xml_escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn word_text_runs(value: &str) -> String {
    let normalized = value.replace("\r\n", "\n").replace('\r', "\n");
    if normalized.is_empty() {
        return "<w:r><w:t></w:t></w:r>".to_string();
    }

    let mut xml = String::new();
    for (index, line) in normalized.split('\n').enumerate() {
        if index > 0 {
            xml.push_str("<w:r><w:br/></w:r>");
        }
        xml.push_str("<w:r><w:t xml:space=\"preserve\">");
        xml.push_str(&xml_escape(line));
        xml.push_str("</w:t></w:r>");
    }
    xml
}

fn word_paragraph(value: &str) -> String {
    format!("<w:p>{}</w:p>", word_text_runs(value))
}

fn word_heading(value: &str, level: u8) -> String {
    let style = if level <= 1 { "Heading1" } else { "Heading2" };
    format!(
        "<w:p><w:pPr><w:pStyle w:val=\"{style}\"/></w:pPr>{}</w:p>",
        word_text_runs(value)
    )
}

fn word_table_cell(value: &str, bold: bool) -> String {
    let runs = if bold {
        format!(
            "<w:r><w:rPr><w:b/></w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r>",
            xml_escape(value)
        )
    } else {
        word_text_runs(value)
    };
    format!("<w:tc><w:tcPr><w:tcW w:w=\"0\" w:type=\"auto\"/></w:tcPr><w:p>{runs}</w:p></w:tc>")
}

fn word_table(headers: &[String], rows: &[Vec<String>]) -> String {
    let mut xml = String::from(
        "<w:tbl><w:tblPr><w:tblStyle w:val=\"TableGrid\"/><w:tblW w:w=\"0\" w:type=\"auto\"/><w:tblBorders><w:top w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:left w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:bottom w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:right w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:insideH w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:insideV w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/></w:tblBorders></w:tblPr>",
    );

    if !headers.is_empty() {
        xml.push_str("<w:tr>");
        for header in headers {
            xml.push_str(&word_table_cell(header, true));
        }
        xml.push_str("</w:tr>");
    }

    for row in rows {
        xml.push_str("<w:tr>");
        for cell in row {
            xml.push_str(&word_table_cell(cell, false));
        }
        xml.push_str("</w:tr>");
    }

    xml.push_str("</w:tbl>");
    xml
}

fn word_content_control(block: &DetailWordExportBlockDto, body: String) -> String {
    format!(
        "<w:sdt><w:sdtPr><w:alias w:val=\"{}\"/><w:tag w:val=\"actrl.block.{}\"/></w:sdtPr><w:sdtContent>{body}</w:sdtContent></w:sdt>",
        xml_escape(&block.label),
        xml_escape(&block.id),
    )
}

fn detail_word_block_xml(block: &DetailWordExportBlockDto) -> String {
    let body = match block.kind.as_str() {
        "heading" => word_heading(&block.label, block.level.unwrap_or(1)),
        "field" => {
            let mut xml = word_heading(&block.label, block.level.unwrap_or(2));
            xml.push_str(&word_paragraph(block.value.as_deref().unwrap_or_default()));
            xml
        }
        "preformatted" => {
            let mut xml = word_heading(&block.label, block.level.unwrap_or(2));
            xml.push_str(&word_paragraph(block.value.as_deref().unwrap_or_default()));
            xml
        }
        "table" => {
            let mut xml = word_heading(&block.label, block.level.unwrap_or(2));
            xml.push_str(&word_table(&block.headers, &block.rows));
            xml
        }
        _ => {
            let mut xml = word_heading(&block.label, block.level.unwrap_or(2));
            xml.push_str(&word_paragraph(block.value.as_deref().unwrap_or_default()));
            xml
        }
    };

    word_content_control(block, body)
}

fn detail_word_document_xml(document: &DetailWordExportDocumentDto) -> String {
    let mut body = String::new();
    body.push_str(&word_heading(&document.title, 1));
    for block in &document.blocks {
        body.push_str(&detail_word_block_xml(block));
    }
    body.push_str("<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\" w:header=\"708\" w:footer=\"708\" w:gutter=\"0\"/></w:sectPr>");

    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>{body}</w:body></w:document>"
    )
}

fn detail_word_metadata_xml(metadata_json: &str) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><actrlExport xmlns=\"urn:a-ctrl:detail-word-export:1\"><json>{}</json></actrlExport>",
        xml_escape(metadata_json)
    )
}

fn detail_word_content_types() -> String {
    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/><Override PartName=\"/word/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml\"/><Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/><Override PartName=\"/docProps/app.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.extended-properties+xml\"/><Override PartName=\"/docProps/custom.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.custom-properties+xml\"/><Override PartName=\"/customXml/item1.xml\" ContentType=\"application/xml\"/></Types>".to_string()
}

fn detail_word_root_rels() -> String {
    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties\" Target=\"docProps/core.xml\"/><Relationship Id=\"rId3\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties\" Target=\"docProps/app.xml\"/><Relationship Id=\"rId4\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties\" Target=\"docProps/custom.xml\"/></Relationships>".to_string()
}

fn detail_word_document_rels() -> String {
    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml\" Target=\"../customXml/item1.xml\"/></Relationships>".to_string()
}

fn detail_word_core_xml(title: &str) -> String {
    let now = now_rfc3339();
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:dcterms=\"http://purl.org/dc/terms/\" xmlns:dcmitype=\"http://purl.org/dc/dcmitype/\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"><dc:title>{}</dc:title><dc:creator>A-Ctrl</dc:creator><cp:lastModifiedBy>A-Ctrl</cp:lastModifiedBy><dcterms:created xsi:type=\"dcterms:W3CDTF\">{}</dcterms:created><dcterms:modified xsi:type=\"dcterms:W3CDTF\">{}</dcterms:modified></cp:coreProperties>",
        xml_escape(title),
        xml_escape(&now),
        xml_escape(&now),
    )
}

fn detail_word_app_xml() -> String {
    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/extended-properties\" xmlns:vt=\"http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes\"><Application>A-Ctrl</Application></Properties>".to_string()
}

fn detail_word_custom_props_xml() -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/custom-properties\" xmlns:vt=\"http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes\"><property fmtid=\"{{D5CDD505-2E9C-101B-9397-08002B2CF9AE}}\" pid=\"2\" name=\"A-Ctrl Export Type\"><vt:lpwstr>{}</vt:lpwstr></property><property fmtid=\"{{D5CDD505-2E9C-101B-9397-08002B2CF9AE}}\" pid=\"3\" name=\"A-Ctrl Schema Version\"><vt:i4>{}</vt:i4></property></Properties>",
        DETAIL_WORD_EXPORT_TYPE,
        DETAIL_WORD_SCHEMA_VERSION,
    )
}

fn detail_word_styles_xml() -> String {
    "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:styles xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:style w:type=\"paragraph\" w:default=\"1\" w:styleId=\"Normal\"><w:name w:val=\"Normal\"/><w:rPr><w:sz w:val=\"22\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Title\"><w:name w:val=\"Title\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"36\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading1\"><w:name w:val=\"heading 1\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"30\"/></w:rPr></w:style><w:style w:type=\"paragraph\" w:styleId=\"Heading2\"><w:name w:val=\"heading 2\"/><w:basedOn w:val=\"Normal\"/><w:rPr><w:b/><w:sz w:val=\"24\"/></w:rPr></w:style><w:style w:type=\"table\" w:styleId=\"TableGrid\"><w:name w:val=\"Table Grid\"/><w:tblPr><w:tblBorders><w:top w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:left w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:bottom w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:right w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:insideH w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/><w:insideV w:val=\"single\" w:sz=\"4\" w:space=\"0\" w:color=\"D9D1C8\"/></w:tblBorders></w:tblPr></w:style></w:styles>".to_string()
}

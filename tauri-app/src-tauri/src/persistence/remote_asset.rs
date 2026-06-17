fn emit_import_asset_progress(
    app: &AppHandle,
    task_id: Option<&str>,
    source: &str,
    phase: &str,
    percent: f64,
    current: u64,
    total: u64,
) {
    let Some(task_id) = task_id.filter(|value| !value.trim().is_empty()) else {
        return;
    };

    let payload = ImportAssetProgressEvent {
        task_id: task_id.to_string(),
        source: source.to_string(),
        phase: phase.to_string(),
        percent,
        current,
        total,
    };
    let _ = app.emit(IMPORT_ASSET_PROGRESS_EVENT, payload);
}

fn read_response_bytes(
    app: &AppHandle,
    task_id: Option<&str>,
    source: &str,
    total: u64,
    response: &mut reqwest::blocking::Response,
) -> io::Result<Vec<u8>> {
    let mut last_progress_emit = Instant::now();
    let mut last_percent = 5.0;

    read_limited_bytes(
        response,
        total,
        MAX_REMOTE_ASSET_DOWNLOAD_BYTES,
        &mut |current, total| {
            let percent = if total > 0 {
                scale_progress(current as usize, total as usize, 5.0, 85.0)
            } else {
                85.0
            };
            let is_complete = total > 0 && current >= total;
            if is_complete
                || percent - last_percent >= 1.0
                || last_progress_emit.elapsed() >= Duration::from_millis(180)
            {
                emit_import_asset_progress(
                    app,
                    task_id,
                    source,
                    "downloading",
                    percent,
                    current,
                    total,
                );
                last_progress_emit = Instant::now();
                last_percent = percent;
            }
        },
    )
}

fn read_limited_bytes<R: Read>(
    reader: &mut R,
    total: u64,
    max_bytes: u64,
    on_progress: &mut dyn FnMut(u64, u64),
) -> io::Result<Vec<u8>> {
    if total > max_bytes {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "remote asset exceeds the download size limit",
        ));
    }

    let capacity = usize::try_from(total.min(max_bytes)).unwrap_or(0);
    let mut bytes = Vec::with_capacity(capacity);
    let mut buffer = [0u8; 16 * 1024];
    let mut current = 0u64;

    loop {
        let read = reader.read(&mut buffer).map_err(io_other)?;
        if read == 0 {
            break;
        }

        let next = current.checked_add(read as u64).ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidData, "remote asset is too large")
        })?;
        if next > max_bytes {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "remote asset exceeds the download size limit",
            ));
        }

        bytes.extend_from_slice(&buffer[..read]);
        current = next;
        on_progress(current, total);
    }

    Ok(bytes)
}

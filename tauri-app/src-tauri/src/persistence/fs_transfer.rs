fn scale_progress(current: usize, total: usize, start: f64, end: f64) -> f64 {
    if total == 0 {
        return end;
    }

    let ratio = (current.min(total) as f64) / (total as f64);
    start + ((end - start) * ratio)
}

fn count_files_recursive(path: &Path) -> io::Result<usize> {
    if !path.exists() {
        return Ok(0);
    }

    let mut total = 0usize;
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let entry_path = entry.path();
        if entry.file_type()?.is_dir() {
            total += count_files_recursive(&entry_path)?;
        } else {
            total += 1;
        }
    }

    Ok(total)
}

fn copy_dir_recursive_with_progress(
    source_dir: &Path,
    target_dir: &Path,
    file_total: usize,
    copied_files: &mut usize,
    on_progress: &mut dyn FnMut(usize, usize),
) -> io::Result<()> {
    fs::create_dir_all(target_dir)?;

    for entry in fs::read_dir(source_dir)? {
        let entry = entry?;
        let source_path = entry.path();
        let target_path = target_dir.join(entry.file_name());

        if entry.file_type()?.is_dir() {
            copy_dir_recursive_with_progress(
                &source_path,
                &target_path,
                file_total,
                copied_files,
                on_progress,
            )?;
        } else {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(&source_path, &target_path)?;
            *copied_files += 1;
            on_progress(*copied_files, file_total);
        }
    }

    Ok(())
}

fn copy_dir_contents_with_progress(
    source_dir: &Path,
    target_dir: &Path,
    file_total: usize,
    copied_files: &mut usize,
    on_progress: &mut dyn FnMut(usize, usize),
) -> io::Result<usize> {
    if !source_dir.exists() {
        return Ok(0);
    }

    fs::create_dir_all(target_dir)?;
    let mut file_count = 0usize;

    for entry in fs::read_dir(source_dir)? {
        let entry = entry?;
        let source_path = entry.path();
        let target_path = target_dir.join(entry.file_name());

        if entry.file_type()?.is_dir() {
            file_count += copy_dir_contents_with_progress(
                &source_path,
                &target_path,
                file_total,
                copied_files,
                on_progress,
            )?;
        } else {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(&source_path, &target_path)?;
            file_count += 1;
            *copied_files += 1;
            on_progress(*copied_files, file_total);
        }
    }

    Ok(file_count)
}

fn zip_directory_to_file_with_progress(
    source_dir: &Path,
    output_path: &Path,
    file_total: usize,
    on_progress: &mut dyn FnMut(usize, usize),
) -> io::Result<()> {
    let file = File::create(output_path)?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut zipped_files = 0usize;

    add_path_to_zip(
        &mut zip,
        source_dir,
        source_dir,
        options,
        file_total,
        &mut zipped_files,
        on_progress,
    )?;
    zip.finish().map_err(zip_to_io_error)?;
    Ok(())
}

fn add_path_to_zip(
    zip: &mut ZipWriter<File>,
    source_root: &Path,
    current_path: &Path,
    options: SimpleFileOptions,
    file_total: usize,
    zipped_files: &mut usize,
    on_progress: &mut dyn FnMut(usize, usize),
) -> io::Result<()> {
    for entry in fs::read_dir(current_path)? {
        let entry = entry?;
        let path = entry.path();
        let relative = path
            .strip_prefix(source_root)
            .map_err(|error| io::Error::new(io::ErrorKind::Other, error.to_string()))?;
        let zip_path = relative.to_string_lossy().replace('\\', "/");

        if entry.file_type()?.is_dir() {
            if !zip_path.is_empty() {
                zip.add_directory(format!("{zip_path}/"), options)
                    .map_err(zip_to_io_error)?;
            }
            add_path_to_zip(
                zip,
                source_root,
                &path,
                options,
                file_total,
                zipped_files,
                on_progress,
            )?;
        } else {
            zip.start_file(zip_path, options).map_err(zip_to_io_error)?;
            let mut source_file = File::open(&path)?;
            io::copy(&mut source_file, zip)?;
            *zipped_files += 1;
            on_progress(*zipped_files, file_total);
        }
    }

    Ok(())
}

fn zip_to_io_error(error: zip::result::ZipError) -> io::Error {
    io::Error::new(io::ErrorKind::Other, error.to_string())
}

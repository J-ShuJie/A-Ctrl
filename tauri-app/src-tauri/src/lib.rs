#[cfg(debug_assertions)]
use std::time::Instant;
use std::{
    fs, io,
    sync::atomic::{AtomicU64, Ordering},
    thread,
    time::Duration,
};
use tauri::{Manager, PhysicalPosition, PhysicalSize, WebviewWindowBuilder};

mod persistence;

const NATIVE_CLOSE_FALLBACK_DELAY: Duration = Duration::from_millis(1500);
const FRONTEND_CLOSE_FALLBACK_DELAY: Duration = Duration::from_secs(45);
const FRONTEND_READY_FALLBACK_DELAY: Duration = Duration::from_secs(5);

#[derive(Default)]
struct CloseRequestState {
    pending_generation: AtomicU64,
    handled_generation: AtomicU64,
    page_load_generation: AtomicU64,
    frontend_ready_generation: AtomicU64,
}

impl CloseRequestState {
    fn begin(&self) -> u64 {
        let generation = self.pending_generation.fetch_add(1, Ordering::SeqCst) + 1;
        self.pending_generation.store(generation, Ordering::SeqCst);
        generation
    }

    fn mark_handled(&self, generation: u64) {
        let current = self.pending_generation.load(Ordering::SeqCst);
        if generation == current {
            self.handled_generation.store(generation, Ordering::SeqCst);
        }
    }

    fn is_pending(&self, generation: u64) -> bool {
        self.pending_generation.load(Ordering::SeqCst) == generation
            && self.handled_generation.load(Ordering::SeqCst) < generation
    }

    fn begin_page_load(&self) -> u64 {
        self.page_load_generation.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn mark_frontend_ready(&self) {
        let generation = self.page_load_generation.load(Ordering::SeqCst);
        self.frontend_ready_generation
            .store(generation, Ordering::SeqCst);
    }

    fn is_page_load_waiting_for_frontend(&self, generation: u64) -> bool {
        self.page_load_generation.load(Ordering::SeqCst) == generation
            && self.frontend_ready_generation.load(Ordering::SeqCst) < generation
    }
}

fn schedule_main_window_close_fallback<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    state: &CloseRequestState,
    delay: Duration,
) -> u64 {
    let generation = state.begin();
    let app = app.clone();

    thread::spawn(move || {
        thread::sleep(delay);
        let state = app.state::<CloseRequestState>();
        if !state.is_pending(generation) {
            return;
        }

        if let Some(window) = app.get_webview_window("main") {
            let _ = window.destroy();
        }
        state.mark_handled(generation);
    });

    generation
}

fn main_window_uses_decorations<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> bool {
    app.config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .map(|window| window.decorations)
        .unwrap_or(true)
}

fn restore_configured_main_window_decorations<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    let uses_decorations = main_window_uses_decorations(app);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_decorations(uses_decorations);
    }
}

fn schedule_frontend_ready_fallback<R: tauri::Runtime>(window: &tauri::WebviewWindow<R>) {
    if window.label() != "main" {
        return;
    }

    let app = window.app_handle().clone();
    let state = app.state::<CloseRequestState>();
    let generation = state.begin_page_load();

    thread::spawn(move || {
        thread::sleep(FRONTEND_READY_FALLBACK_DELAY);
        let state = app.state::<CloseRequestState>();
        if !state.is_page_load_waiting_for_frontend(generation) {
            return;
        }

        if let Some(window) = app.get_webview_window("main") {
            let _ = window.set_decorations(true);
        }
    });
}

#[tauri::command]
fn begin_main_window_close_request(
    app: tauri::AppHandle,
    state: tauri::State<'_, CloseRequestState>,
) -> u64 {
    schedule_main_window_close_fallback(&app, &state, FRONTEND_CLOSE_FALLBACK_DELAY)
}

#[tauri::command]
fn cancel_main_window_close_request(request_id: u64, state: tauri::State<'_, CloseRequestState>) {
    state.mark_handled(request_id);
}

#[tauri::command]
fn mark_main_window_ready(app: tauri::AppHandle, state: tauri::State<'_, CloseRequestState>) {
    state.mark_frontend_ready();
    restore_configured_main_window_decorations(&app);
}

fn create_main_window<R: tauri::Runtime>(app: &tauri::App<R>) -> tauri::Result<()> {
    #[cfg(debug_assertions)]
    let started_at = Instant::now();
    let handle = app.handle();
    let webview_data_dir = persistence::portable_webview_data_dir(handle)?;
    let workspaces_dir = persistence::portable_workspaces_dir(handle)?;
    let tmp_dir = persistence::portable_tmp_dir(handle)?;
    let ui_packs_dir = persistence::portable_ui_packs_dir(handle)?;

    fs::create_dir_all(&webview_data_dir)?;
    fs::create_dir_all(&workspaces_dir)?;
    fs::create_dir_all(&tmp_dir)?;
    fs::create_dir_all(&ui_packs_dir)?;
    app.state::<tauri::scope::Scopes>()
        .allow_directory(&workspaces_dir, true)?;
    app.state::<tauri::scope::Scopes>()
        .allow_directory(&tmp_dir, true)?;
    app.asset_protocol_scope()
        .allow_directory(&ui_packs_dir, true)?;
    #[cfg(debug_assertions)]
    eprintln!(
        "[startup] prepare portable dirs: {:.1}ms",
        started_at.elapsed().as_secs_f64() * 1000.0
    );

    let window_config = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .cloned()
        .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "main window config not found"))?;

    #[cfg(debug_assertions)]
    let window_build_started_at = Instant::now();
    WebviewWindowBuilder::from_config(app, &window_config)?
        .data_directory(webview_data_dir)
        .on_page_load(|window, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Started) {
                schedule_frontend_ready_fallback(&window);
            }
        })
        .build()?;
    #[cfg(debug_assertions)]
    eprintln!(
        "[startup] webview window build: {:.1}ms",
        window_build_started_at.elapsed().as_secs_f64() * 1000.0
    );
    #[cfg(debug_assertions)]
    eprintln!(
        "[startup] create main window total: {:.1}ms",
        started_at.elapsed().as_secs_f64() * 1000.0
    );
    Ok(())
}

#[cfg(desktop)]
fn apply_startup_window_layout<R: tauri::Runtime>(app: &tauri::App<R>) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };

    let monitor = match window.current_monitor()? {
        Some(monitor) => Some(monitor),
        None => app.primary_monitor()?,
    };
    let Some(monitor) = monitor else {
        return Ok(());
    };

    // Use the monitor work area so taskbars and docks are accounted for.
    let work_area = monitor.work_area();
    let target_width = (work_area.size.width / 2).max(1);
    let target_height = (work_area.size.height / 2).max(1);

    window.set_size(PhysicalSize::new(target_width, target_height))?;
    let outer_size = window.outer_size()?;
    let target_x =
        work_area.position.x + (work_area.size.width as i32 - outer_size.width as i32) / 2;
    let target_y =
        work_area.position.y + (work_area.size.height as i32 - outer_size.height as i32) / 2;
    window.set_position(PhysicalPosition::new(target_x, target_y))?;

    Ok(())
}

#[cfg(not(desktop))]
fn apply_startup_window_layout<R: tauri::Runtime>(_app: &tauri::App<R>) -> tauri::Result<()> {
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(persistence::PersistenceState::default())
        .manage(CloseRequestState::default())
        .setup(|app| {
            #[cfg(debug_assertions)]
            let setup_started_at = Instant::now();
            create_main_window(app)?;
            apply_startup_window_layout(app)?;
            #[cfg(debug_assertions)]
            eprintln!(
                "[startup] setup total: {:.1}ms",
                setup_started_at.elapsed().as_secs_f64() * 1000.0
            );
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }

            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                let app = window.app_handle();
                let state = app.state::<CloseRequestState>();
                schedule_main_window_close_fallback(app, &state, NATIVE_CLOSE_FALLBACK_DELAY);
            }
        })
        .invoke_handler(tauri::generate_handler![
            begin_main_window_close_request,
            cancel_main_window_close_request,
            mark_main_window_ready,
            persistence::load_workspace_snapshot,
            persistence::save_workspace_snapshot,
            persistence::open_record_item_folder,
            persistence::ensure_default_export_dir,
            persistence::check_export_directory_exists,
            persistence::prepare_unique_export_directory,
            persistence::import_remote_asset,
            persistence::discard_temp_import_asset,
            persistence::fetch_fal_share_import,
            persistence::fetch_xiaoyunque_share_import,
            persistence::import_actrl_package,
            persistence::import_ui_pack,
            persistence::list_ui_packs,
            persistence::remove_ui_pack,
            persistence::read_ui_pack_file,
            persistence::get_ui_pack_asset_url,
            persistence::read_import_json_file,
            persistence::read_import_text_file,
            persistence::export_record_package,
            persistence::export_record_media,
            persistence::export_detail_word_document
        ])
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

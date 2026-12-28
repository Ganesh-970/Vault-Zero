// VaultZero Phase 2 — Native Desktop Shell (macOS & Windows via Tauri v2)
// Wraps the exact same React/WebCrypto/IndexedDB app from apps/web/dist into a ~10 MB binary.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

#[tauri::command]
fn get_platform_info() -> serde_json::Value {
    serde_json::json!({
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "engine": "VaultZero Tauri v2",
        "encryption": "AES-256-GCM"
    })
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_platform_info])
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("VaultZero — Encrypted Multi-Cloud Vault");
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running VaultZero desktop application");
}

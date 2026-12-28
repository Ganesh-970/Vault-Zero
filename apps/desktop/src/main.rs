// VaultZero Phase 2 — Native Desktop Shell (macOS, Windows & Linux via Tauri v2)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const LIVE_URL: &str = "https://ganesh-970.github.io/Vault-Zero/";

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
            // Ensure main window opens the verified live HTTPS VaultZero app with dark frame-0 background
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("VaultZero — Encrypted Multi-Cloud Vault");
                let _ = window.set_background_color(Some(tauri::window::Color(9, 9, 11, 255)));
                if let Ok(url) = LIVE_URL.parse() {
                    let _ = window.navigate(url);
                }
            } else if let Ok(url) = LIVE_URL.parse() {
                let _ = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                    .title("VaultZero — Encrypted Multi-Cloud Vault")
                    .inner_size(1280.0, 820.0)
                    .min_inner_size(880.0, 580.0)
                    .center()
                    .background_color(tauri::window::Color(9, 9, 11, 255))
                    .build();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running VaultZero desktop application");
}

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{webview::NewWindowResponse, Url, WebviewUrl, WebviewWindowBuilder};

const HOME: &str = "https://socialboost.nl/";

/// Pages (and embedded frames) that may load inside the app window. Everything else opens in the system browser.
fn stays_inside(url: &Url) -> bool {
    if matches!(url.scheme(), "about" | "data" | "blob" | "tauri") {
        return true;
    }
    let host = url.host_str().unwrap_or("");
    url.scheme() == "https"
        && ["socialboost.nl", "youtube-nocookie.com", "youtube.com", "google.com", "gstatic.com", "challenges.cloudflare.com"]
            .iter()
            .any(|d| host == *d || host.ends_with(&format!(".{d}")))
}

fn open_outside(url: &Url) {
    if matches!(url.scheme(), "https" | "http" | "mailto") {
        let _ = open::that(url.as_str());
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let script = format!(
                "window.__SB_APP__={{version:'{}',platform:'{}'}};",
                env!("CARGO_PKG_VERSION"),
                if cfg!(target_os = "macos") { "mac" } else { "windows" }
            );
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(HOME.parse().expect("home url")))
                .title("SocialBoost Leonida")
                .inner_size(1280.0, 840.0)
                .min_inner_size(390.0, 600.0)
                .initialization_script(&script)
                .on_navigation(|url| {
                    let inside = stays_inside(url);
                    if !inside {
                        open_outside(url);
                    }
                    inside
                })
                .on_new_window(|url, _features| {
                    open_outside(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SocialBoost Leonida");
}

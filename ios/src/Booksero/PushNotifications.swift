import UIKit
import UserNotifications
import WebKit
import FirebaseMessaging

// Most strona ↔ powłoka dla pushy (1.1.3, publikacja 210). Strona
// (client/src/lib/push.ts) wysyła wiadomości "push-permission-state",
// "push-permission-request" i "push-token"; odpowiedzi idą zdarzeniami
// o tych samych nazwach na window. Token FCM strona zgłasza panelowi
// (POST /api/client/push/subscribe, transport "fcm", platforma "ios").

// Tekst jako literał JS (z cudzysłowami, bezpieczne znaki specjalne).
private func jsString(_ s: String) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: [s]),
          let arr = String(data: data, encoding: .utf8) else { return "\"\"" }
    return String(arr.dropFirst().dropLast())
}

// Skrypt na stronie, gdy jest już wczytana; inaczej ponowna próba za sekundę.
// Booksero.webView bywa jeszcze nil (token FCM przychodzi tuż po starcie).
func evaluateWhenReady(_ script: String) {
    DispatchQueue.main.async {
        if let wv = Booksero.webView, !wv.isHidden, !wv.isLoading {
            wv.evaluateJavaScript(script)
        } else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { evaluateWhenReady(script) }
        }
    }
}

private func dispatchToWeb(event: String, detail: String) {
    evaluateWhenReady("window.dispatchEvent(new CustomEvent(\(jsString(event)), { detail: \(jsString(detail)) }))")
}

func sendFcmTokenToWebView(token: String) {
    evaluateWhenReady("window.__booktagoFcmToken = \(jsString(token)); window.dispatchEvent(new CustomEvent('push-token', { detail: \(jsString(token)) }))")
}

func handlePushPermission() {
    guard firebaseReady else { return dispatchToWeb(event: "push-permission-request", detail: "denied") }
    UNUserNotificationCenter.current().getNotificationSettings { settings in
        switch settings.authorizationStatus {
        case .notDetermined:
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { granted, error in
                let ok = granted && error == nil
                if ok { DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() } }
                dispatchToWeb(event: "push-permission-request", detail: ok ? "granted" : "denied")
            }
        case .authorized, .provisional, .ephemeral:
            DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() }
            dispatchToWeb(event: "push-permission-request", detail: "granted")
        default:
            dispatchToWeb(event: "push-permission-request", detail: "denied")
        }
    }
}

func handlePushState() {
    guard firebaseReady else { return dispatchToWeb(event: "push-permission-state", detail: "unsupported") }
    UNUserNotificationCenter.current().getNotificationSettings { settings in
        let state: String
        switch settings.authorizationStatus {
        case .notDetermined: state = "notDetermined"
        case .denied: state = "denied"
        case .authorized: state = "authorized"
        case .ephemeral: state = "ephemeral"
        case .provisional: state = "provisional"
        @unknown default: state = "unknown"
        }
        dispatchToWeb(event: "push-permission-state", detail: state)
    }
}

func handleFCMToken() {
    guard firebaseReady else { return }
    DispatchQueue.main.async {
        Messaging.messaging().token { token, error in
            if let token = token, !token.isEmpty, error == nil {
                sendFcmTokenToWebView(token: token)
            } else {
                // Brak tokenu (np. jeszcze bez zgody albo bez sieci) — strona czeka do limitu czasu.
                print("FCM token unavailable: \(String(describing: error))")
            }
        }
    }
}

// Stuknięcie w powiadomienie: `data.url` z panelu (kontrakt §3.4).
//  - ścieżka względna albo adres aplikacji (allowedOrigins) → w aplikacji;
//  - strony publiczne panelu (potwierdzenie, odwołanie, opinia, płatność) → Safari;
//  - inne domeny — nic nie otwieramy.
let panelHosts: [String] = ["panel.booktago.com", "panel.booksero.com"]

func openFromNotification(userInfo: [AnyHashable: Any]) {
    guard let raw = userInfo["url"] as? String, !raw.isEmpty else { return }
    let url: URL?
    if raw.hasPrefix("/") && !raw.hasPrefix("//") {
        url = URL(string: raw, relativeTo: rootUrl)?.absoluteURL
    } else {
        url = URL(string: raw)
    }
    guard let target = url, target.scheme?.lowercased() == "https", let host = target.host?.lowercased() else { return }

    if allowedOrigins.contains(where: { hostMatches(host, origin: $0) }) {
        DispatchQueue.main.async {
            if let wv = Booksero.webView {
                wv.load(URLRequest(url: target))
            } else {
                // Zimny start: ViewController wczyta ten adres zamiast strony głównej.
                SceneDelegate.universalLinkToLaunch = target
            }
        }
    } else if panelHosts.contains(host) {
        DispatchQueue.main.async { UIApplication.shared.open(target) }
    }
}

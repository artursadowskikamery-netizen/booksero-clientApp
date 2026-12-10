import UIKit
import UserNotifications
import FirebaseCore
import FirebaseMessaging

// Push na iPhonie (1.1.3, publikacja 210): Firebase Cloud Messaging → Apple APNs.
// Firebase startuje tylko z PRAWDZIWYM GoogleService-Info.plist (projekt
// booktago-beb5e). Z pustym wzorem szablonu PWABuilder aplikacja działa jak
// 1.1.2 — bez pushy, ale bez awarii (Messaging bez FirebaseApp.configure()
// kończy aplikację).
var firebaseReady = false

private func prawdziwaKonfiguracjaFirebase() -> Bool {
    guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
          let plist = NSDictionary(contentsOfFile: path),
          let projekt = plist["PROJECT_ID"] as? String else { return false }
    return !projekt.isEmpty && projekt != "pwabuilder-ios-template"
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window : UIWindow?

    func application(_ application: UIApplication,
                       didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {

        UNUserNotificationCenter.current().delegate = self

        if prawdziwaKonfiguracjaFirebase() {
            FirebaseApp.configure()
            firebaseReady = true
            Messaging.messaging().delegate = self
            // Zgodę na powiadomienia pokazuje dopiero strona (Profil, po rezerwacji)
            // przez handlePushPermission. Jeśli klientka już się zgodziła, rejestrujemy
            // telefon w APNs przy każdym starcie — Firebase odświeża wtedy token.
            UNUserNotificationCenter.current().getNotificationSettings { settings in
                switch settings.authorizationStatus {
                case .authorized, .provisional, .ephemeral:
                    DispatchQueue.main.async { application.registerForRemoteNotifications() }
                default:
                    break
                }
            }
        }
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        // Token APNs → Firebase (zamienia go na token FCM). Przy włączonym
        // swizzlingu Firebase robi to sam; jawne przypisanie niczego nie psuje.
        if firebaseReady { Messaging.messaging().apnsToken = deviceToken }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        print("Unable to register for remote notifications: \(error.localizedDescription)")
    }
}

extension AppDelegate : UNUserNotificationCenterDelegate {

    // Powiadomienie przy otwartej aplikacji — pokazujemy baner jak w tle.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([[.banner, .list, .sound]])
    }

    // Stuknięcie w powiadomienie — otwieramy `data.url` (kontrakt §3.4).
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        openFromNotification(userInfo: response.notification.request.content.userInfo)
        completionHandler()
    }
}

extension AppDelegate : MessagingDelegate {
    // Przy każdym starcie i przy każdej wymianie tokenu FCM — strona zgłasza go panelowi.
    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        guard let token = fcmToken, !token.isEmpty else { return }
        sendFcmTokenToWebView(token: token)
    }
}

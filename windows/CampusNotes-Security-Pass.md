# CampusNotes Multi-Platform Logo & Security Pass Summary

## App Logo Assets
- Master 1024x1024 PNG: `assets/campusnotes-logo-1024.png`
- Web / PWA / Apple Touch: `frontend/public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon.png`, `manifest.webmanifest`
- Android Adaptive & Launcher Icons: `frontend/android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/`
- iOS Xcode AppIcon: `frontend/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`
- Windows 10/11 Multi-Resolution Icon: `windows/campusnotes.ico`

## Security Pass Controls (Android, iOS & Windows 10/11)
1. **App Security Pass (PIN + Biometrics / Windows Hello / Face ID):**
   - Backend API (`/api/auth/security-pass`, `/setup`, `/verify`, `DELETE`): hashes 4-8 digit PINs with bcrypt (12 rounds) and records audit events (`SECURITY_PASS_ENABLED`, `SECURITY_PASS_VERIFIED`, `SECURITY_PASS_FAILED`).
   - WebAuthn Platform Authenticator (`frontend/src/utils/biometricPass.js`): unlocks using Windows Hello (Windows 10/11), Face ID / Touch ID (iOS), or Android Fingerprint / Screen Lock, with PIN keypad fallback.
2. **Android Hardening:**
   - `allowBackup="false"`, `usesCleartextTraffic="false"`, `network_security_config.xml` enforcing TLS/HTTPS, `USE_BIOMETRIC` permission, `FLAG_SECURE` window protection, WebView `setAllowFileAccess(false)` & `setSafeBrowsingEnabled(true)`, and R8/ProGuard release signing (`CampusNotes-release.apk`).
3. **iOS Hardening:**
   - `NSAppTransportSecurity` (`NSAllowsArbitraryLoads = false`), `NSFaceIDUsageDescription`, `ITSAppUsesNonExemptEncryption = false`.
4. **Windows 10/11 Hardening & App Launcher:**
   - `Install-CampusNotes-Windows.ps1` installs Desktop & Start Menu shortcuts using `windows/campusnotes.ico` in HTTPS `--app` mode with HSTS, `Permissions-Policy`, `Referrer-Policy`, and Windows Hello passkey unlock.

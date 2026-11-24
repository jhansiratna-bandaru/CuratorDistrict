# Curator District: Android and iPhone apps

## What is prepared

- Capacitor 8 with Android and iOS projects.
- Application identifier: `app.lovable.d7502dcbe44842a298644f5b5865362d`.
- Capacitor project name: `clever-deal-hunt`; device display name: **Curator District**.
- Preview configuration loads the Lovable sandbox. Release configuration bundles the website instead.
- Existing CD logo used for launcher icons. Android signing files are excluded from source control.

No signed APK, AAB, or IPA has been generated. This workspace has neither Android SDK/Java nor macOS/Xcode. Native-device behavior is not yet verified.

## Run locally

1. Connect/export this project to your own GitHub repository in Lovable. Download the latest source to your computer.
2. Install Node.js 22 or newer and run `npm install`.
3. Install Android Studio and its SDK for Android. For iPhone, use a Mac with Xcode. Capacitor 8 requires Java 21 for Android; see its current environment requirements.
4. Android and iOS folders are already included. Only if missing, run `npx cap add android` or `npx cap add ios`.
5. Run `npx cap update android` or `npx cap update ios`.
6. Run `npm run build`, then `npx cap sync`.
7. Run `npx cap run android` or `npx cap run ios`. You can also use `npx cap open android` or `npx cap open ios` to select a device and run through the platform tools.

After every change, first update your local project from the connected repository, rebuild with `npm run build`, then run `npx cap sync` again.

## Store release (not the preview server)

Build the website with `npm run build`, then sync with the release flag:

```bash
# macOS/Linux
CAPACITOR_BUILD_MODE=release npx cap sync
```

```powershell
# Windows PowerShell
$env:CAPACITOR_BUILD_MODE = "release"
npx cap sync
```

Verify the generated native `capacitor.config.json` has **no server.url and no cleartext flag** before archiving. The default `npx cap sync` is for development and includes the sandbox URL; never submit it to an app store.

- Android: open Android Studio, configure your signing key locally, increment version/build number, and generate a signed Android App Bundle for Google Play.
- iPhone: open Xcode, select your Apple Developer team, configure signing, increment version/build number, archive, and upload through App Store Connect/TestFlight.
- Keep signing keys, provisioning profiles, and passwords outside this repository.

## Required before submission

- Test real-device email/password login, session restoration, logout, role-based dashboards, uploads, cart/Stripe returns, and affiliate links.
- Implement and verify native Google sign-in and email-confirmation callbacks. The existing browser-origin redirects are not yet a verified native OAuth flow; do not assume Google sign-in works inside the app WebView.
- Add and test explicit system-browser handling for external merchant/payment/social links and app-return links.
- Review Apple sign-in requirements if offering Google sign-in; implement the appropriate sign-in option before submission where required.
- Provide privacy disclosures, account-deletion access, support information, screenshots, content ratings, and any relevant tracking consent. Community content needs a store-policy review of reporting/blocking/moderation.
- Confirm digital creator plans comply with store payment policies. Physical-product Stripe checkout is distinct from digital subscriptions; do not assume both can use the same mobile payment flow.
- Review iPhone/iPad safe areas, software keyboards, Android back behavior, offline/network errors, and supported device versions. No offline capability or push notifications was added.

## References

- [Capacitor environment setup](https://capacitorjs.com/docs/getting-started/environment-setup)
- [Capacitor developer workflow](https://capacitorjs.com/docs/basics/workflow)
- [Lovable blog: Chrome extension and Capacitor customer story](https://lovable.dev/blog/supercharge-lovable-chrome-extension) — a relevant story, not a native setup guide.
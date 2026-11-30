# Home Box Android

[简体中文](README.md) · **English**

A Chinese-language Android client for self-hosted Home Box. Tap the **+** in the bottom navigation to add an item, location, or tag. You can search, edit, and delete items, take photos, or attach pictures from your gallery.

## Connect to Home Box

1. Generate a user API key on your profile page in the Home Box web app.
2. Install `dist/homebox.apk`, then enter the API key and a server address your phone can reach. You can use the site root, a reverse proxy subpath, or the full URL ending in `/api/v1`.
3. Once the connection is verified, the app saves your credentials in Android encrypted storage. Open **设置** (Settings) to replace the key, change servers, or disconnect.

Use HTTPS or connect over HTTP on a trusted local network. The app asks for confirmation the first time you connect over HTTP because the API key travels in plain text. On Android 17, grant local network access to reach a server on your LAN. In the Android Studio emulator, use `http://10.0.2.2:7745` to reach Home Box running on the host at its default port.

## Screenshots

These screenshots show a fictional print studio’s inventory.

| Item list | Item details |
| :---: | :---: |
| <img src="docs/screenshots/items.webp" alt="Print studio inventory with thumbnails, storage locations, and quantities" width="310"> | <img src="docs/screenshots/item-details.webp" alt="Tidal Study screen print with its full storage path, tags, description, and image" width="310"> |

| Expanded location tree | Add menu |
| :---: | :---: |
| <img src="docs/screenshots/locations.webp" alt="Expanded studio location tree showing a flat-file drawer inside the print cabinet" width="310"> | <img src="docs/screenshots/add-menu.webp" alt="The center plus button opens a fan-shaped menu for adding items, locations, and tags" width="310"> |

## Local development and builds

Use Node.js 22.18 or later with TypeScript type stripping, npm, JDK 17 or 21, and the Android SDK. Set `JAVA_HOME` and `ANDROID_HOME`, install Android SDK Platform 37 and Build Tools 37, and accept the SDK licenses. The build script also uses Bash, OpenSSL, and the JDK’s `keytool`.

```sh
npm ci
npm run typecheck
npm test
npm run android
```

To build and install a standalone APK with the JavaScript bundle and assets included, run:

```sh
npm run apk
adb install -r dist/homebox.apk
```

The first APK build creates the app’s signing key in `.signing/`. Back up this Git-ignored directory so future builds can update existing installations. Expo Prebuild generates the Android project from the native settings in `app.json`.

## GitHub Releases

Publishing a release or prerelease triggers GitHub Actions to check out the tagged code, run the checks, build the APK, verify its signature, and attach `homebox.apk` to the release. The tagged commit must include the release workflow.

Add these repository secrets under **Settings → Secrets and variables → Actions**. The release keystore uses PKCS12 format with the key alias `homebox`. The key and keystore share a password.

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The release keystore encoded as a single line of Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | The release keystore password |

## Compatibility and features

The app works with Home Box servers that support user API keys and the `/api/v1/entities`, `/entity-types`, and `/tags` endpoints. On first connection, it selects the first collection returned by the server. To switch collections, open **设置 → 当前集合** (Settings → Current collection). The app remembers your choice when you reopen it.

You can create, view, edit, and delete items, and browse and create locations and tags. Reading or changing inventory requires a connection to the server. Saved connection settings are retained while offline. If a photo upload fails, you can retry that photo from the save results screen.

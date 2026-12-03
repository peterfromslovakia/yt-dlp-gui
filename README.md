# YT Downloader

Desktop app (Electron + React) for downloading YouTube videos via yt-dlp and ffmpeg. Paste a link, choose quality and format, and the app downloads it — no terminal, no manual tool installation required.

**Supported platforms:** macOS (Apple Silicon and Intel), Windows x64, Linux x64

## Download

Go to [Releases](../../releases) and download the installer for your platform:

| Platform | File |
|---|---|
| macOS (Apple Silicon / Intel) | `YT Downloader-x.x.x-arm64.dmg` / `-x64.dmg` |
| Windows | `YT Downloader-x.x.x-x64.exe` (NSIS installer) |
| Linux | `YT Downloader-x.x.x-x64.AppImage` |

The app bundles yt-dlp, ffmpeg and ffprobe — nothing else needs to be installed.

**System requirements:**

| Platform | Minimum version |
|---|---|
| macOS | macOS 15 Sequoia |
| Windows | Windows 10 64-bit |
| Linux | Ubuntu 20.04 / Fedora 36 or equivalent |

> **macOS note:** The app is not signed or notarized. On first launch, right-click the app and choose Open, then confirm.

## Features

- Single video, playlist or channel (pick individual items)
- Quality selection based on what YouTube offers for that video
- Video formats: MP4, MOV, MKV. Audio only: MP3, M4A, WAV
- Optional re-encoding to H.264 or HEVC (useful for DaVinci Resolve and QuickTime at 1440p / 4K)
- Browser cookies support for age-restricted or private videos (Chrome, Firefox, Safari, Brave, Edge, Opera)
- Subtitles (SK, CS, EN as .srt) and thumbnail image
- Queue with two parallel downloads, progress bar, speed, ETA, cancel
- Retry button for failed downloads
- Notifications on completion

## Updates

- **yt-dlp:** The app checks for a newer yt-dlp version on GitHub at startup and shows an update button. YouTube regularly changes its internals — keep yt-dlp current for reliable downloads.
- **App:** A new release banner appears when a newer app version is available on GitHub.

## Security

- Window runs with `contextIsolation` and `sandbox`, no `nodeIntegration`, restricted permissions (notifications only).
- IPC messages are accepted only from the app's own page.
- URLs are validated (http/https only) and passed to yt-dlp as arguments, never through a shell.
- DevTools are disabled in production builds.

## Building from source

Requirements: Node.js 18+, npm.

```bash
git clone https://github.com/peterfromslovakia/yt-downloader.git
cd yt-downloader
npm install
```

**Development (hot reload):**
```bash
npm run dev
```

**Build installer for the current platform:**
```bash
npm run dist        # full installer (.dmg / .exe / .AppImage)
npm run dist:dir    # quick test: unpacked app without installer
```

`npm run dist` automatically downloads yt-dlp, ffmpeg and ffprobe into `resources/bin/` before building. To download them separately:
```bash
npm run prepare:tools
```

**Cross-platform builds via GitHub Actions:**

The included workflow (`.github/workflows/release.yml`) builds all platforms automatically. Push a version tag to trigger it:

```bash
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions will build macOS arm64 DMG, macOS x64 DMG, Windows NSIS installer and Linux AppImage, then create a GitHub Release with all four files attached. No local cross-compilation tools needed.

## License

MIT — see [LICENSE](LICENSE). Note: bundled ffmpeg is licensed under LGPL 2.1+ (the static build from ffmpeg-static). yt-dlp is licensed under the Unlicense.

## Disclaimer

Only download your own content, Creative Commons videos, or videos with the author's permission. Downloading other people's videos violates YouTube's Terms of Service.

![Build](https://github.com/peterfromslovakia/yt-dlp-gui/actions/workflows/release.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-blue)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey)
![yt-dlp](https://img.shields.io/badge/tool-yt--dlp-red)
![Electron](https://img.shields.io/badge/built%20with-Electron-47848F)
![Last commit](https://img.shields.io/github/last-commit/peterfromslovakia/yt-dlp-gui)
[![Release](https://img.shields.io/github/v/release/peterfromslovakia/yt-dlp-gui)](https://github.com/peterfromslovakia/yt-dlp-gui/releases)
[![Downloads](https://img.shields.io/github/downloads/peterfromslovakia/yt-dlp-gui/total)](https://github.com/peterfromslovakia/yt-dlp-gui/releases)

[English](#english) · [Slovensky](#slovensky)

---

<a name="english"></a>
# YT Downloader

A desktop app for downloading YouTube videos — paste a link, choose quality and format, done. No terminal, no manual tool installation required. yt-dlp, ffmpeg and ffprobe are bundled inside the installer.

Built with **Electron + React** for macOS, Windows and Linux.

---

## Download

Go to [Releases](https://github.com/peterfromslovakia/yt-dlp-gui/releases) and download **only the installer** for your platform:

| Platform | Download |
|---|---|
| macOS Apple Silicon | `YT-Downloader-x.x.x-arm64.dmg` |
| Windows | `YT-Downloader-x.x.x-x64.exe` |
| Linux | `YT-Downloader-x.x.x-x86_64.AppImage` |

The other files in the release (`.blockmap`, `.yml`, source code) are used internally by the app for updates — you do not need to download them.

**System requirements:** macOS 15 Sequoia · Windows 10 64-bit · Ubuntu 20.04 / Fedora 36 or equivalent

> **macOS note:** The app is not signed or notarized. On first launch, right-click the app and choose Open, then confirm. If macOS says the app is damaged, open Terminal and run: `xattr -cr /Applications/YT\ Downloader.app`

---

## Features

- Single video, playlist or channel (pick individual items)
- Quality selection based on what YouTube actually offers for each video
- Video formats: MP4, MOV, MKV — Audio only: MP3, M4A, WAV
- Optional re-encoding to H.264 or HEVC (useful for DaVinci Resolve and QuickTime at 1440p / 4K)
- Browser cookies support for age-restricted or private videos (Chrome, Firefox, Safari, Brave, Edge, Opera)
- Subtitles (SK, CS, EN as .srt) and thumbnail image
- Queue with up to 4 parallel downloads (configurable), progress bar, speed, ETA, cancel
- Download a specific segment (start/end time)
- Filename template: title only, uploader + title, date + title, or full default
- Persistent preferences — quality, format, encoding and other options remembered between sessions
- Download history with reveal-in-Finder button
- Retry button for failed downloads
- Notifications on completion
- SK / EN interface

---

## Updates

- **yt-dlp:** The app checks for a newer yt-dlp version on GitHub at startup and shows an update button. YouTube regularly changes its internals — keep yt-dlp current for reliable downloads.
- **App:** A new release banner appears when a newer app version is available on GitHub.

---

## Security

- Window runs with `contextIsolation` and `sandbox`, no `nodeIntegration`, restricted permissions (notifications only).
- IPC messages are accepted only from the app's own page.
- URLs are validated (http/https only) and passed to yt-dlp as arguments, never through a shell.
- DevTools are disabled in production builds.

---

## Building from source

Requirements: Node.js 18+, npm.

```bash
git clone https://github.com/peterfromslovakia/yt-dlp-gui.git
cd yt-dlp-gui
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

Push a version tag to trigger a build for all platforms:

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions will build macOS arm64 DMG, Windows NSIS installer and Linux AppImage, then create a GitHub Release with all three files.

---

## License

MIT — see [LICENSE](LICENSE). Bundled ffmpeg is licensed under LGPL 2.1+ (ffmpeg-static). yt-dlp is licensed under the Unlicense.

## Disclaimer

Only download your own content, Creative Commons videos, or videos with the author's permission. Downloading other people's videos violates YouTube's Terms of Service.

---

<a name="slovensky"></a>
# YT Downloader

Desktopová appka na sťahovanie YouTube videí — vlož odkaz, vyber kvalitu a formát, hotovo. Bez terminálu, bez manuálnej inštalácie nástrojov. yt-dlp, ffmpeg aj ffprobe sú pribalené v inštalátore.

Postavená na **Electron + React** pre macOS, Windows a Linux.

---

## Stiahnutie

Prejdi na [Releases](https://github.com/peterfromslovakia/yt-dlp-gui/releases) a stiahni **len inštalátor** pre svoju platformu:

| Platforma | Stiahni |
|---|---|
| macOS Apple Silicon | `YT-Downloader-x.x.x-arm64.dmg` |
| Windows | `YT-Downloader-x.x.x-x64.exe` |
| Linux | `YT-Downloader-x.x.x-x86_64.AppImage` |

Ostatné súbory v release (`.blockmap`, `.yml`, zdrojový kód) používa appka interne na aktualizácie - nie je potrebné ich sťahovať.

**Systémové požiadavky:** macOS 15 Sequoia · Windows 10 64-bit · Ubuntu 20.04 / Fedora 36 alebo ekvivalent

> **Poznámka pre macOS:** Appka nie je podpísaná ani notarizovaná. Pri prvom spustení klikni pravým tlačidlom na appku, vyber Otvoriť a potvrď. Ak macOS hlási, že appka je poškodená, otvor Terminal a spusti: `xattr -cr /Applications/YT\ Downloader.app`

---

## Funkcie

- Jednotlivé video, playlist alebo kanál (výber konkrétnych položiek)
- Výber kvality podľa toho, čo YouTube pre dané video skutočne ponúka
- Video formáty: MP4, MOV, MKV — Len zvuk: MP3, M4A, WAV
- Voliteľné prekódovanie do H.264 alebo HEVC (vhodné pre DaVinci Resolve a QuickTime pri 1440p / 4K)
- Podpora cookies prehliadača pre vekovo obmedzené alebo súkromné videá (Chrome, Firefox, Safari, Brave, Edge, Opera)
- Titulky (SK, CS, EN ako .srt) a náhľadový obrázok
- Fronta s až 4 paralelnými sťahovaniami (nastaviteľné), progress bar, rýchlosť, ETA, zrušenie
- Stiahnutie len časti videa (začiatok/koniec časového úseku)
- Šablóna názvu súboru: len názov, autor + názov, dátum + názov alebo plný predvolený formát
- Pamätanie volieb — kvalita, formát, kódovanie a ďalšie nastavenia sa pamätajú medzi spusteniami
- História stiahnutí s tlačidlom na zobrazenie súboru vo Finderi
- Tlačidlo pre zopakovanie neúspešného sťahovania
- Notifikácie po dokončení
- Rozhranie SK / EN

---

## Aktualizácie

- **yt-dlp:** Appka pri štarte kontroluje novšiu verziu yt-dlp na GitHube a zobrazí tlačidlo na aktualizáciu. YouTube pravidelne mení svoje interné API — udržiavaj yt-dlp aktuálny.
- **Appka:** Keď vyjde nová verzia na GitHube, zobrazí sa banner s odkazom na stiahnutie.

---

## Bezpečnosť

- Okno beží s `contextIsolation` a `sandbox`, bez `nodeIntegration`, povolené len notifikácie.
- IPC správy prijíma len z vlastnej stránky appky.
- URL adresy sú validované (len http/https) a predávané yt-dlp ako argumenty, nikdy cez shell.
- DevTools sú v produkcii zakázané.

---

## Build zo zdrojového kódu

Požiadavky: Node.js 18+, npm.

```bash
git clone https://github.com/peterfromslovakia/yt-dlp-gui.git
cd yt-dlp-gui
npm install
```

**Vývoj (hot reload):**
```bash
npm run dev
```

**Build inštalátora pre aktuálnu platformu:**
```bash
npm run dist        # plný inštalátor (.dmg / .exe / .AppImage)
npm run dist:dir    # rýchly test: rozbalená appka bez inštalátora
```

`npm run dist` automaticky stiahne yt-dlp, ffmpeg a ffprobe do `resources/bin/` pred buildom. Stiahnuť ich samostatne:
```bash
npm run prepare:tools
```

**Cross-platform build cez GitHub Actions:**

Pushni verziový tag a build prebehne automaticky pre všetky platformy:

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions zbuilduje macOS arm64 DMG, Windows NSIS inštalátor a Linux AppImage a vytvorí GitHub Release so všetkými troma súbormi.

---

## Licencia

MIT — pozri [LICENSE](LICENSE). Pribalený ffmpeg je licencovaný pod LGPL 2.1+ (ffmpeg-static). yt-dlp je licencovaný pod Unlicense.

## Upozornenie

Sťahuj len vlastný obsah, videá pod Creative Commons licenciou alebo videá so súhlasom autora. Sťahovanie cudzích videí je v rozpore s podmienkami používania YouTube.

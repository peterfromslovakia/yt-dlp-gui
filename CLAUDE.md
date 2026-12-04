# YT Downloader

Desktop appka (Electron + React + Vite) nad `yt-dlp` a `ffmpeg`. Autor: Peter Obala. Vloží sa odkaz, vyberie sa kvalita a formát a appka stiahne video (MP4, MOV, MKV alebo len zvuk), voliteľne s prekódovaním do HEVC alebo H.264.

## Príkazy

- `npm run dev`: vývojový režim (Vite na porte 5173 a Electron)
- `npm run dist:dir`: rýchly build appky do `release/mac-arm64/` (test zabalenej verzie)
- `npm run dist`: hotový `.dmg` (len arm64, bez podpisu)
- `npm run audit:runtime`: audit len balíkov, ktoré idú do appky (má byť 0)
- Vyžaduje `brew install yt-dlp ffmpeg`. Appka ich hľadá v `/opt/homebrew/bin`, `/usr/local/bin` a v PATH.

## Štruktúra

- `electron/main.js`: hlavný proces, IPC, fronta (max 2 paralelne), nastavenia, blokovanie uspania
- `electron/ytdlp.js`: načítanie metadát, sťahovanie cez yt-dlp (fáza 1), prekódovanie cez ffmpeg (fáza 2)
- `electron/tools.js`: hľadanie binárok, detekcia čipu a hardvérových enkodérov
- `electron/updates.js`: kontrola verzií (GitHub) a aktualizácia yt-dlp cez `brew upgrade`
- `electron/preload.js`: most do rozhrania (`window.api`)
- `src/App.jsx`, `src/i18n.js`, `src/styles.css`: rozhranie a preklady SK/EN

## Pravidlá

- Každý nový text v rozhraní ide do `src/i18n.js` v SK aj EN so zhodnými kľúčmi. Chybové kódy z hlavného procesu majú tvar `ERR_*` a prekladajú sa kľúčom `err.ERR_*`.
- Bezpečnosť neoslabovať: `contextIsolation`, `sandbox`, bez `nodeIntegration`, IPC len cez `handle()` (overuje odosielateľa), povolené oprávnenia len pre notifikácie.
- Procesy spúšťať cez `spawn` alebo `execFile` s poľom argumentov, nikdy cez shell. Pred odkaz do yt-dlp dávať `--`. Odkazy overovať (`isHttpUrl`).
- Odkaz na vydanie sa otvára len ak patrí repozitáru v `APP_REPO` (`electron/updates.js`).

## Dôležité technické rozhodnutia

- Presnú cestu k súboru dostávame z `--print after_move:DONE|%(filepath)s` (s fallbackom na parsovanie výpisu).
- `--recode-video` v yt-dlp preskočí prekódovanie, ak je kontajner už cieľový, preto prekódovanie robíme vlastným krokom cez ffmpeg. Originál sa pri prekódovaní sťahuje do MKV a ponecháva sa (predvolene).
- Hardvérové kódovanie (`hevc_videotoolbox`, `h264_videotoolbox`) sa použije, ak ho ffmpeg ponúka a čip (Auto, Apple Silicon, Intel) to dovoľuje. Inak sa použije libx265 alebo libx264. Bitrate je podľa rozlíšenia (zdroj z YouTube v 4K má približne 23 Mb/s, vyššie hodnoty kvalitu nezlepšia).
- Nad 1080p YouTube ponúka len VP9 alebo AV1, takže MP4 a MOV bez prekódovania nemusia ísť v QuickTime a Resolve. Odporúčaný je MKV alebo prekódovanie.

## Git

- Autor commitov je nastavený na skrytý GitHub e-mail `116816584+peterfromslovakia@users.noreply.github.com`. Neprepisuj ho a nepoužívaj iný e-mail.
- Repozitár je verejný na GitHub: https://github.com/peterfromslovakia/yt-dlp-gui. Pushuj len na výslovný pokyn.
- Zvyšné nálezy `npm audit` sú vo vývojových nástrojoch (vite, electron-builder). Nepúšťaj `npm audit fix --force`.

## Otvorené úlohy

- Otestovať tlačidlo aktualizácie yt-dlp, keď vyjde novšia verzia.
- Vylepšenia: kontrola voľného miesta, voliteľne ProRes alebo DNxHR.
- Upozornenie o podmienkach YouTube priamo v rozhraní appky.
- Podpis a notarizácia macOS buildu, keď sa bude appka zdieľať.
- Zvážiť vstavanie yt-dlp a ffmpeg (pozor na GPL licenciu ffmpeg z Homebrew).

## Dokončené (v0.2.0)

- Všetky kombinácie sťahovania otestované: MP4/MKV/MOV, HEVC HW+SW, H.264, MP3/M4A/WAV, titulky, náhľad, časový úsek, zrušenie, playlist, 4K.
- Nové funkcie v0.2.0: história, pamätanie volieb, paralelné sťahovania (nastaviteľné), šablóna názvu súboru, sťahovanie len časti videa (časový úsek).
- Windows ICO ikona (build/icon.ico, 6 veľkostí: 16-256px).
- Licencia (MIT), anglické README, Dependabot, GitHub Actions pre mac/win/linux buildy.

## Štýl komunikácie

Odpovedaj po slovensky. V dokumentácii a texte nepoužívaj dlhé pomlčky uprostred viet ani emoji. Pri technických krokoch vysvetli, čo príkaz overuje alebo mení.

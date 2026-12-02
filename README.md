# YT Downloader

Desktop appka (Electron + React) nad yt-dlp a ffmpeg. Vložíš odkaz, vyberieš kvalitu a formát (MP4, MOV, MKV alebo len zvuk) a appka to stiahne.

## Požiadavky (macOS)

```bash
brew install yt-dlp ffmpeg
```

## Spustenie

```bash
npm install
npm run dev      # vývojový režim s hot reloadom
npm run start    # build a spustenie
npm run dist     # vytvorí .dmg v priečinku release/
```

## Funkcie

- Jedno video, playlist alebo kanál (výber položiek)
- Kvalita podľa toho, čo YouTube pre dané video ponúka
- Formáty videa: MP4, MOV, MKV. Zvuk: MP3, M4A, WAV
- Voliteľné prekódovanie do H.264 a AAC (kompatibilita s DaVinci Resolve a QuickTime pri 1440p a 4K)
- Titulky (SK, CS, EN ako .srt) a náhľadový obrázok
- Fronta s dvoma paralelnými sťahovaniami, progress, rýchlosť a ETA, zrušenie

## Aktualizácie

- **yt-dlp:** appka pri štarte porovná tvoju verziu s najnovšou na GitHube a ponúkne tlačidlo na aktualizáciu (cez `brew upgrade yt-dlp`, alebo `yt-dlp -U` pri inej inštalácii). YouTube mení svoje rozhranie, takže bez aktualizácie sťahovanie po čase prestane fungovať.
- **Appka:** pri novom vydaní na GitHube sa zobrazí upozornenie s odkazom na stiahnutie. Automatická tichá aktualizácia vyžaduje podpísanú a notarizovanú appku (Apple Developer účet).
- Kontrolu pri štarte možno vypnúť v nastaveniach.

## Bezpečnosť

- Okno beží s `contextIsolation` a `sandbox`, bez `nodeIntegration`, so zakázanými oprávneniami (povolené sú len notifikácie).
- IPC správy prijíma len z vlastnej stránky appky.
- Odkazy sa overujú (len http a https) a do `yt-dlp` sa odovzdávajú ako argumenty, nie cez shell.
- Zraniteľnosti v závislostiach kontroluj príkazom `npm run audit:runtime` (len balíky, ktoré sa dostanú do appky) a `npm audit` (vrátane nástrojov na build). Electron aktualizuj pravidelne, podporované sú len posledné tri hlavné verzie.

## Poznámka

Sťahuj len vlastný obsah, videá s Creative Commons licenciou alebo so súhlasom autora. Sťahovanie cudzích videí porušuje podmienky používania YouTube.

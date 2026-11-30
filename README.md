# myVis

## Musikdaten hinzufügen

Lege deine Spotify- und Apple-Music-CSV-Exporte in `src/lib/data/` ab. Der Dateiname muss
`spotify` beziehungsweise `apple` enthalten, damit die Quelle erkannt wird. Die Spaltennamen
werden anhand der unterstützten Varianten in `src/lib/data/columns.ts` erkannt.

## Genres über Last.fm abrufen

Erstelle einen Last.fm-API-Key und kopiere `.env.example` nach `.env`. Trage den Key dort ein:

```sh
cp .env.example .env
```

Der API-Key wird nur vom lokalen Skript verwendet und nicht in das Browser-Bundle eingebunden.
Starte den Genre-Abruf mit:

```sh
npm run genres
```

Das Skript fragt vor dem Lauf testweise Metallica ab und speichert den fortsetzbaren Cache in
`src/lib/data/artist-genres.json`. Zum begrenzten Testlauf kannst du
`npm run genres -- --limit 10` verwenden.

## Headphone chart

Place the Apple Health export at `src/lib/data/headphone/headphone_data.csv` and the example audio
at `src/lib/data/example-song.mp3`. The chart uses `HEADPHONE_YEAR` (currently `2026`) and ignores
rows from other years. Its main settings are `AVERAGING_METHOD` (`energy` or `arithmetic`),
`WHO_CRITICAL_DB`, `CLIP_SECONDS`, `TARGET_RMS`, and `LOCALE` (`en-GB`).

The example's playback loudness is only normalized digitally; the page cannot determine real sound
pressure level. What you hear depends on your device and operating-system volume.

## Entwicklung

```sh
npm run dev
npm run check
npm run build
```

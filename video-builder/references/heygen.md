# HeyGen: Aufrufe, Szenentypen, Stolperfallen

Alle Aufrufe laufen über den HeyGen-Connector (MCP). Werkzeugnamen ohne Präfix.

## Reihenfolge

1. `get_account_info`: Credits vor dem Rendern notieren.
2. `create_asset_upload_batch` mit `title` und `files: [{filename, content_type, size_bytes}]`. Größe exakt (`stat -f %z` bzw. `os.path.getsize`). Antwort wörtlich als `batch.json` speichern.
3. `scripts/upload.py batch.json <dateien in derselben Reihenfolge>`. Das Skript nimmt `upload_url` und `upload_headers` aus der Antwort (`content-type` und `x-amz-server-side-encryption: AES256` sind Pflicht, sonst 403). URLs gelten 24 Stunden.
4. `complete_asset_batch {batchId}`, danach `get_asset_batch {batchId}` (etwa alle 10 s), bis `counts_by_status` nur `completed` zeigt. Die `video_id` der Einträge ist die `asset_id` für den Plan. **Erst dann rendern**: Vorher antwortet `create_video_from_studio` mit 400 „asset not found“. Das kostet nichts, aber eine Runde. (Einmal ging das Rendern schon, als `get_asset` eine URL lieferte; darauf ist kein Verlass.) Für viele Videos auf einmal: `scripts/batch.py` ([serie.md](serie.md)).
5. `scripts/studio.py plan.json` → `plan.studio.json`.
6. Kosten nennen, Freigabe abwarten, dann `create_video_from_studio` mit `title`, `aspectRatio`, `resolution`, `scenes` aus `plan.studio.json`.
7. `get_video {video_id}` in vernünftigen Abständen (ein Video von 2–3 Minuten braucht einige Minuten), dann `show_video`. `video_url` zum Herunterladen.
8. `get_account_info` erneut: tatsächliche Kosten notieren.

## Szenentypen in `create_video_from_studio`

Avatar im Bild:

```json
{"type": "avatar_video", "input": {
  "type": "avatar", "avatar_id": "<look>", "voice_id": "<voice>",
  "voice_settings": {"engine_settings": {"engine_type": "heygen_voice", "model": "heygen-voice-1"}, "locale": "en-GB"},
  "engine": {"type": "heygen-avatar-6-turbo"}, "script": "…"}}
```

Animationsclip mit Stimme:

```json
{"type": "video", "source": {"type": "asset_id", "asset_id": "<clip>"},
 "playback": {"mode": "freeze", "mute": true},
 "voice_id": "<voice>", "voice_settings": {…}, "script": "…"}
```

Standbild (Folie) mit Stimme: wie `video`, aber `"type": "image"` und ohne `playback`.

`freeze` heißt: Ist der Sprechtext länger als der Clip, bleibt das letzte Bild stehen. Darauf baut das ganze Verfahren.

## Stimme

- Geklonte Stimmen (Instant Clone) mit Engine `heygen_voice`, Modell `heygen-voice-1`.
- **Englisch immer mit `locale: "en-GB"`**. Ohne Locale spricht die Klon-Stimme mit deutlich stärkerem deutschem Akzent; im A/B/C/D-Vergleich (2026-11) war britisches Englisch klar am besten. Ähnlichkeit auf dem Standard des Klons lassen.
- Tempo: gemessen 2,7 bis 2,9 Wörter pro Sekunde (Portfolio-Video 2,86). `words_per_second` in `cast.json` steht auf 2,8; `studio.py` rechnet für die Warnung zur letzten Bewegung mit 8 % schnellerer Stimme. **Deutsch (ohne Locale) ist deutlich langsamer: 2,33 Wörter pro Sekunde** (Non-Identity-Video, 404 Wörter in 173 s); `studio.py` nimmt für `lang: de` 2,3, `plan.json` kann `words_per_second` setzen.
- Deutsch: **ohne Locale**. `get_video_voice_capabilities` führt `de-DE` (wie `de-AT`, `de-CH`) nur für die Engine Mockingbird, nicht für `heygen_voice`; mit dem Klon ist für Deutsch nur „ohne Locale“ möglich, also der natürliche Akzent der Lehrperson. Ein Testclip ohne Locale gegen `de-DE` erübrigt sich damit. Für Englisch gibt es `en-GB`, `en-US` und `en-AU` mit `heygen_voice`. Vor einer neuen Sprache die Tabelle prüfen. `plan.json` kann die Locale mit `"locale"` überschreiben.
- `voice_id` immer explizit übergeben, auch wenn die Avatar-Gruppe eine Standardstimme hat; eine gelöschte Standardstimme führt sonst zu 404.

## Aussprache im Sprechtext

- Zahlen so schreiben, wie sie gelesen werden sollen: `30,400` liest die Stimme korrekt; Währungen ausschreiben, wenn es um den Klang geht („500 euros“).
- Firmennamen mit „&“ im Sprechtext als „and“ schreiben (`Cobble and Co.`). Bei Abkürzungen im Zweifel ausschreiben.
- Formeln nicht als Zeichen in den Text, sondern ausformulieren („cost minus residual value“).

## Kosten (Erfahrungswerte, Creator-Plan, Avatar 6 Turbo, 1080p)

| Video | Länge | Credits |
|---|---|---|
| Testclip Avatar | 15 s | ca. 4 |
| Folienvideo mit 2 Avatar-Szenen | 2:53 | ca. 9 |
| Animationsvideo mit 2 Avatar-Szenen | 2:18–2:27 | 6–9 |
| Herleitung (Portfolio), 2 Avatar-Szenen, 8 Clips | 3:13 | 9 |
| Essay (Rawls, Schleier), 2 Avatar-Szenen, 9 Clips | 2:34 | 9 |
| Essay (Non-Identity) EN + DE, je 2 Avatar-Szenen, 9 Clips | 2:30 + 2:53 | 22 zusammen |

| BUA1, 82 Videos (Kap. 1–10), je 2 Avatar-Szenen, 1:10–2:15 | 1:51 im Mittel | 4,0–4,4 pro Minute |

Faustregel im Skript: 4,4 Credits pro Minute (`credits_per_minute` in `cast.json`). Die älteren Einzelvideos lagen bei 3–3,6; für Freigaben die höhere Zahl nennen. Avatar-Szenen sind der teure Teil; reine Stimmszenen kosten wenig.

## Looks und Avatare

- `list_avatar_groups`, `list_avatar_looks {group_id}`, `show_avatars` zum Ansehen. Die Galerie von `show_avatars` wird nicht in jedem Client angezeigt. Für Stock-Avatare (z. B. einen Gast) deshalb Namen und Look-Namen nennen und die ID selbst mit `list_avatar_looks` auflösen.
- Neue Looks: Bild mit `create_image` (Referenzbild bearbeiten) erzeugen, ggf. `create_image_upscale`, dann `create_photo_avatar` mit `avatarGroupId`. Kostet Credits; nur mit Freigabe.
- Looks löschen (`delete_avatar_look`) nur auf ausdrücklichen Wunsch und nach Nennung, welcher Look es ist.

## Stolperfallen

- 404 bei der Stimme: Standardstimme der Gruppe gelöscht → `voice_id` explizit setzen.
- 403 beim Upload: Header fehlen oder Dateigröße weicht von `size_bytes` ab.
- Szene beginnt mitten in der Bewegung: Clips stehen ohne Übergang hintereinander; in den Vorlagen beginnt jede Bewegung deshalb frühestens bei 0,2–0,4 s.
- Clip länger als Sprechtext: Bild und Ton laufen auseinander; `studio.py` warnt.
- `VIDEO_RENDER_FAILED` (z. B. „Failed to download edit … edit_maskfix.json“): ein Fehler bei HeyGen, kein Fehler im Plan. Ein zweiter Render mit demselben Plan lief durch. Er kostet erneut Credits, also nur im freigegebenen Rahmen und im Render-Log vermerken.
- Hochladen und Rendern aus einem Subagenten heraus wurde vom Berechtigungs-Klassifikator blockiert. Beides in der Hauptsession machen; Status, Download und Fertigstellen dürfen Subagenten übernehmen.

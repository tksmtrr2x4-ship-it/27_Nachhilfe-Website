# Upload-Kanal

Ein Link, den Jill selbst öffnet und schließt. Wer ihn hat, gibt ohne
Anmeldung und ohne Schülerakte Dateien ab, zum Beispiel Fotos vom Heft.

## Bedienung

- **Öffnen:** Verwaltung → Schüler:innen → Uploads → „Upload-Link öffnen“.
  Überschrift, Hinweis, Laufzeit (1, 7, 30 oder 90 Tage) und auf Wunsch eine
  Schülerakte. Im Schülerprofil geht dasselbe direkt für diese Akte.
- **Weitergeben:** „Link teilen“ oder „QR-Code zeigen“ (in der Stunde vom
  Bildschirm scannen, fotografieren, hochladen).
- **Ansehen:** Neue Dateien erscheinen in der Liste (alle 10 Sekunden) und als
  Punkt auf der Übersicht, bis sie angesehen oder geladen wurden.
- **Schließen:** Danach nimmt der Link nichts mehr an. Wieder öffnen geht.

## Wer hochlädt

- Sieht nur die eigenen Dateien dieses Besuchs, nie die der anderen, und kann
  sie bis zum Neuladen der Seite wieder löschen.
- Der Name ist freiwillig. Gespeichert werden Datei, Uhrzeit und dieser Name,
  keine IP-Adresse (nginx protokolliert wie überall gekürzt).
- Fotos (JPG, HEIC, WebP) speichert der Browser vor dem Hochladen neu: höchstens
  3000 Pixel, ohne Aufnahmeort. Kann er ein Format nicht lesen (HEIC außerhalb
  von Safari), geht das Original hoch, dann auch mit diesen Angaben.

## Technik

- Regeln `lib/uploads/regeln.js`, Dateien `lib/uploads/ablage.js`, Kanäle
  `lib/uploads/kanaele.js` (MongoDB `upload_kanaele`).
- Öffentlich: Seite `/hochladen/<token>`, `POST`/`DELETE`
  `/api/upload/<token>/dateien`. Es gibt bewusst kein `GET`.
  Verwaltung: `/api/admin/uploads`, `/api/admin/uploads/<id>/<datei>`.
- Erlaubt: PDF, JPG, PNG, WebP, GIF, HEIC, DOCX, PPTX, XLSX, ODT, ODP, ODS, TXT.
  Geprüft wird der Inhalt (erste Bytes), nicht der Name. Kein HTML, kein SVG,
  keine Archive, keine Office-Formate mit Makros. Es gibt keinen Virenscanner.
- Grenzen: 50 MB je Datei, 100 Dateien und 500 MB je Kanal, 5 GB insgesamt,
  zwölf Uploads gleichzeitig.
- Ablage: Unterordner `.kanaele` in `RAUM_DATEIEN_PATH`
  (`/var/lib/lernsprung-raum`), also **außerhalb der täglichen Sicherung**.
- Löschen: 30 Tage nach Ablauf oder Schließen automatisch (stündlich,
  `lib/raum/aufraeumen.js`), sofort mit „Löschen“ oder mit dem Schülerprofil.

## Server

nginx braucht für Dateien über 1 MB die `location` für
`/api/upload/…/dateien` aus `deploy/nginx/lernsprung-vs.de.conf`:

```bash
cd /var/www/lernsprung && sudo bash deploy/haertung-einrichten.sh nginx
```

## Datenschutzerklärung (Vorschlag, nicht eingebaut)

> **Dateien abgeben.** Über einen Upload-Link können Sie mir ohne Anmeldung
> Dateien schicken, etwa Fotos aus dem Heft. Ich speichere die Dateien, den
> Zeitpunkt und, wenn Sie ihn angeben, Ihren Namen auf meinem Server in
> Deutschland und nutze sie nur für den Unterricht. Sie werden spätestens
> 30 Tage nach dem Schließen des Links gelöscht.

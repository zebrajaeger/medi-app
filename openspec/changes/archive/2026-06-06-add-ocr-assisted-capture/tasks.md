## 1. Provider Adapter

- [x] 1.1 Implementiere einen serverseitigen OpenAI-kompatiblen Adapter mit `text`- und `vision`-Requests.
- [x] 1.2 Implementiere Konfigurationsvalidierung fuer `LLM_*` Variablen (enabled, base URL, key, model, timeout, retries).
- [x] 1.3 Implementiere sanitisiertes Fehler-/Timeout-Handling mit nachvollziehbaren Server-Logs ohne Secrets.

## 2. OCR API und Validierung

- [x] 2.1 Implementiere einen geschuetzten OCR-Analyse-Endpunkt fuer Bild-Uploads.
- [x] 2.2 Implementiere strukturierte OCR-Ausgabe (Kandidaten + Confidence/Ambiguitaeten).
- [x] 2.3 Stelle sicher, dass ohne Nutzerbestaetigung keine OCR-Werte persistiert werden.

## 3. Frontend Review Flow

- [x] 3.1 Implementiere Upload-UI fuer OCR-Fotos inkl. Qualitaetshinweisen.
- [x] 3.2 Implementiere Kandidaten-Review mit manueller Korrektur vor finalem Speichern.
- [x] 3.3 Implementiere Fallback-Hinweis bei deaktiviertem oder nicht verfuegbarem Provider.

## 4. Privacy und QA

- [x] 4.1 Implementiere Standardverhalten ohne Bild-Retention.
- [x] 4.2 Fuege Tests fuer Provider-Disablement, Confirmation-Gate und Fehlerpfade hinzu.
- [x] 4.3 Verifiziere, dass keine diagnostischen Formulierungen in OCR-Antworten erscheinen.

## 5. OCR UX Verfeinerung

- [x] 5.1 Starte OCR automatisch nach Fotoaufnahme oder Dateiauswahl.
- [x] 5.2 Uebernehme OCR-Werte automatisch bei hoher Confidence.
- [x] 5.3 Zeige "Werte uebernehmen" nur, wenn erkannte Werte noch nicht uebernommen wurden.
- [x] 5.4 Zeige inline Validierungsgruende fuer Messwerte und deaktiviere Save bei ungueltigen Eingaben.
- [x] 5.5 Ermoegliche Kamera- und Dateiauswahl als getrennte Aktionen mit geraeteabhaengiger Kamera-Verfuegbarkeit.

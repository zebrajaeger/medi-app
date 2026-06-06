## 1. Provider Adapter

- [ ] 1.1 Implementiere einen serverseitigen OpenAI-kompatiblen Adapter mit `text`- und `vision`-Requests.
- [ ] 1.2 Implementiere Konfigurationsvalidierung fuer `LLM_*` Variablen (enabled, base URL, key, model, timeout, retries).
- [ ] 1.3 Implementiere sanitisiertes Fehler-/Timeout-Handling mit nachvollziehbaren Server-Logs ohne Secrets.

## 2. OCR API und Validierung

- [ ] 2.1 Implementiere einen geschuetzten OCR-Analyse-Endpunkt fuer Bild-Uploads.
- [ ] 2.2 Implementiere strukturierte OCR-Ausgabe (Kandidaten + Confidence/Ambiguitaeten).
- [ ] 2.3 Stelle sicher, dass ohne Nutzerbestaetigung keine OCR-Werte persistiert werden.

## 3. Frontend Review Flow

- [ ] 3.1 Implementiere Upload-UI fuer OCR-Fotos inkl. Qualitaetshinweisen.
- [ ] 3.2 Implementiere Kandidaten-Review mit manueller Korrektur vor finalem Speichern.
- [ ] 3.3 Implementiere Fallback-Hinweis bei deaktiviertem oder nicht verfuegbarem Provider.

## 4. Privacy und QA

- [ ] 4.1 Implementiere Standardverhalten ohne Bild-Retention.
- [ ] 4.2 Fuege Tests fuer Provider-Disablement, Confirmation-Gate und Fehlerpfade hinzu.
- [ ] 4.3 Verifiziere, dass keine diagnostischen Formulierungen in OCR-Antworten erscheinen.

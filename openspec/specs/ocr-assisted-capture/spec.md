# ocr-assisted-capture Specification

## Purpose
TBD - created by archiving change add-ocr-assisted-capture. Update Purpose after archive.
## Requirements
### Requirement: OCR liefert nur Kandidatenwerte
Das System SHALL aus einem Bild eines Blutdruckmessgeraets nur Kandidatenwerte ableiten und diese als unverbindliche Vorschlaege behandeln.

#### Scenario: OCR analysiert ein Foto
- **WHEN** ein authentifizierter Benutzer ein Foto zur OCR-Analyse hochlaedt
- **THEN** liefert das System Kandidaten fuer systolisch, diastolisch und Puls inklusive Unsicherheits-/Ambiguitaetsinformationen

### Requirement: Nutzerbestaetigung vor Persistenz
Das System SHALL keinen OCR-Wert in `blood_pressure_readings` persistieren, bevor der Benutzer die vorgeschlagenen Werte bestaetigt oder korrigiert und aktiv speichert.

#### Scenario: OCR Kandidat liegt vor
- **WHEN** OCR-Kandidaten angezeigt werden
- **THEN** muss der Benutzer die Werte vor dem finalen Speichern bestaetigen oder korrigieren

### Requirement: OpenAI-kompatibler Provider-Adapter
Das System SHALL OCR- und spaetere Erklaerungsanfragen ueber eine serverseitige OpenAI-kompatible Provider-Abstraktion ausfuehren und die Konfiguration aus Environment-Variablen beziehen.

#### Scenario: Provider ist konfiguriert
- **WHEN** `LLM_ENABLED=true` und die Provider-Variablen gesetzt sind
- **THEN** verwendet der Server den konfigurierten Provider mit `LLM_PRIMARY_BASE_URL`, `LLM_PRIMARY_API_KEY`, `LLM_PRIMARY_VISION_MODEL`, optionalem `LLM_SECONDARY_*` Fallback sowie `LLM_TIMEOUT_MS` und `LLM_MAX_RETRIES`

### Requirement: Provider-Disablement und Fallback
Das System SHALL bei deaktiviertem oder nicht verfuegbarem Provider die bestehende manuelle Erfassung unveraendert weiter unterstuetzen.

#### Scenario: Provider nicht verfuegbar
- **WHEN** der Provider deaktiviert, fehlkonfiguriert oder nicht erreichbar ist
- **THEN** meldet die App OCR als nicht verfuegbar und die manuelle Datenerfassung bleibt funktionsfaehig

### Requirement: Datenschutz fuer Bildverarbeitung
Das System SHALL hochgeladene Bilder standardmaessig nicht dauerhaft speichern und nur die fuer den OCR-Flow erforderlichen Metadaten verarbeiten.

#### Scenario: OCR-Verarbeitung abgeschlossen
- **WHEN** die OCR-Antwort erstellt wurde
- **THEN** wird das Originalbild ohne explizite Retention-Einstellung verworfen

### Requirement: Keine medizinische Diagnose
Das System SHALL OCR-Ergebnisse als technische Extraktionshilfe darstellen und SHALL NOT daraus medizinische Diagnose- oder Behandlungsaussagen ableiten.

#### Scenario: OCR-Ergebnis wird angezeigt
- **WHEN** der Benutzer Kandidatenwerte sieht
- **THEN** enthaelt die Anzeige keinen diagnostischen oder therapeutischen Rat

### Requirement: OCR-Start nach Bildauswahl
Das System SHALL die OCR-Analyse automatisch starten, sobald ein Foto aufgenommen oder eine Bilddatei ausgewaehlt wurde.

#### Scenario: Bild wurde ausgewaehlt
- **WHEN** der Benutzer ein Bild fuer OCR auswaehlt
- **THEN** startet die OCR-Analyse ohne zusaetzlichen manuellen Startschritt
- **AND** die UI zeigt einen klaren Laufstatus bis zur Antwort

### Requirement: Auto-Uebernahme bei hoher OCR-Confidence
Das System SHALL OCR-Werte bei hoher Confidence automatisch in die Messwertfelder uebernehmen.

#### Scenario: OCR liefert hohe Confidence mit erkannten Werten
- **WHEN** OCR fuer mindestens einen Messwert (systolisch/diastolisch/puls) eine hohe Confidence liefert
- **THEN** werden die erkannten Werte automatisch in die Eingabefelder uebernommen
- **AND** die Messwertquelle wird als OCR markiert

#### Scenario: OCR liefert keine erkannten Werte
- **WHEN** OCR keine konkreten Messwerte extrahieren konnte
- **THEN** wird kein "Werte uebernehmen"-Schritt angeboten

### Requirement: Sichtbare Messwertvalidierung vor Save
Das System SHALL vor dem Speichern die Messwerte validieren und SHALL den Save-Button bei ungueltigen Werten deaktivieren.

#### Scenario: Ungueltige oder fehlende Messwerte
- **WHEN** ein Pflichtwert fehlt oder eine Plausibilitaetsregel verletzt ist
- **THEN** zeigt die UI konkrete Validierungshinweise direkt im Formular
- **AND** der Button "Messwert speichern" ist deaktiviert


# pattern-detection-insights Specification

## Purpose
TBD - created by archiving change add-pattern-detection-insights. Update Purpose after archive.
## Requirements
### Requirement: Deterministische Musterkandidaten
Das System SHALL Event-zu-Messwert-Musterkandidaten mit deterministischen oder statistischen Verfahren auf strukturierten Daten berechnen.

#### Scenario: Insight-Berechnung gestartet
- **WHEN** ein Benutzer die Musteranalyse fuer einen Zeitraum anfragt
- **THEN** berechnet das System Kandidaten aus Zeitfenstern, Baseline-Vergleichen und Sample Counts ohne LLM-Entscheidungslogik

### Requirement: Transparente Datengrundlage
Das System SHALL fuer jeden Musterkandidaten die verwendete Datengrundlage und Analyseparameter offenlegen.

#### Scenario: Insight wird angezeigt
- **WHEN** ein Kandidat in API oder UI ausgegeben wird
- **THEN** enthaelt er mindestens Zeitfenster, Anzahl beruecksichtigter Messwerte/Events und eine Limitationsangabe

### Requirement: Optionaler LLM-Erklaerungsschritt
Das System MAY einen LLM-Text zur Verstaendlichkeit eines Kandidaten erzeugen, SHALL den Kandidaten selbst aber unveraendert aus der strukturierten Berechnung ableiten.

#### Scenario: LLM-Erklaerung ist aktiviert
- **WHEN** der Benutzer eine Klartext-Erklaerung anfordert und Provider verfuegbar ist
- **THEN** liefert das System eine Erklaerung zusaetzlich zur unveraenderten, strukturierten Kandidatenbasis

### Requirement: Fallback ohne Provider
Das System SHALL Musterkandidaten auch ohne LLM-Provider vollstaendig liefern koennen.

#### Scenario: LLM deaktiviert oder nicht erreichbar
- **WHEN** `LLM_ENABLED=false` oder der Provider ausfaellt
- **THEN** liefert die App weiterhin strukturierte Insights ohne Erklaerungstext

### Requirement: Keine medizinische Diagnose
Das System SHALL Insight-Ergebnisse als persoenliche Beobachtungen darstellen und SHALL NOT Diagnose- oder Behandlungsempfehlungen ausgeben.

#### Scenario: Insight-Text im Frontend
- **WHEN** ein Insight angezeigt wird
- **THEN** wird neutral formuliert und medizinischer Rat ausgeschlossen


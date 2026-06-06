# llm-insight-explanations Specification

## Purpose
TBD - created by archiving change add-pattern-detection-insights. Update Purpose after archive.
## Requirements
### Requirement: Erklaerung basiert auf strukturiertem Input
Das System SHALL LLM-Erklaerungen nur aus bereits berechneten, strukturierten Insight-Kandidaten erzeugen.

#### Scenario: Erklaerung wird erzeugt
- **WHEN** ein Kandidat fuer Klartext aufbereitet wird
- **THEN** verwendet das System den bestehenden Kandidatendatensatz als Eingabe und fuehrt keine neue LLM-basierte Musterentscheidung aus

### Requirement: Sanitized Provider-Kommunikation
Das System SHALL nur notwendige, minimierte Daten an den LLM-Provider senden und SHALL sensible Zugangsdaten serverseitig halten.

#### Scenario: Anfrage an OpenAI-kompatiblen Provider
- **WHEN** eine Erklaerung angefordert wird
- **THEN** bleibt der API-Key serverseitig und es werden keine unnoetigen persoenlichen Rohdaten uebertragen

### Requirement: Benutzerkontrolle fuer Erklaerungen
Das System SHALL Erklaerungsfunktionen deaktivierbar machen, ohne die Kernanalyse zu beeintraechtigen.

#### Scenario: Erklaerungsfeature deaktiviert
- **WHEN** `LLM_ENABLED=false`
- **THEN** zeigt die Anwendung nur strukturierte Insights ohne Erklaerungstext


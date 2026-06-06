# llm-provider-adapter Specification

## Purpose
TBD - created by archiving change add-ocr-assisted-capture. Update Purpose after archive.
## Requirements
### Requirement: Serverseitige Provider-Konfiguration
Das System SHALL die OpenAI-kompatible Provider-Konfiguration ausschliesslich serverseitig verarbeiten.

#### Scenario: Browser laedt Anwendung
- **WHEN** der Browser die App startet
- **THEN** sind `LLM_PRIMARY_API_KEY`, `LLM_SECONDARY_API_KEY` und rohe Provider-Credentials nicht im Frontend-Bundle oder in API-Antworten enthalten

### Requirement: Einheitliche Request-Schnittstelle
Das System SHALL eine einheitliche interne Adapter-Schnittstelle fuer Text- und Vision-Requests bereitstellen.

#### Scenario: OCR und Erklaerungs-Feature teilen Provider
- **WHEN** unterschiedliche Feature-Services eine LLM-Anfrage stellen
- **THEN** nutzen sie dieselbe serverseitige Adapter-Schnittstelle fuer Transport, Timeout und Retry-Verhalten

### Requirement: Mehrere OpenAI-kompatible Provider mit Fallback
Das System SHALL mehrere optional konfigurierte OpenAI-kompatible Provider in definierter Reihenfolge unterstuetzen.

#### Scenario: Primaerer Provider nicht erreichbar
- **WHEN** der primaere Provider einen retryfaehigen Upstream-Fehler liefert oder nicht erreichbar ist
- **THEN** versucht der Adapter automatisch den naechsten konfigurierten Provider in Reihenfolge

### Requirement: Modell-Discovery fuer konfigurierte Provider
Das System SHALL eine serverseitige Modellabfrage ueber alle konfigurierten und erreichbaren Provider bereitstellen.

#### Scenario: Authentifizierter Modelllistenabruf
- **WHEN** ein authentifizierter API-Request die Modellliste anfragt
- **THEN** liefert die API verfuegbare Modell-IDs inklusive Provider-Zuordnung ohne Secrets preiszugeben

### Requirement: Kontrolliertes Fehlerverhalten
Das System SHALL bei Provider-Fehlern strukturierte, benutzerverstaendliche Fehler liefern, ohne vertrauliche Provider-Details zu leaken.

#### Scenario: Upstream-Fehler beim Provider
- **WHEN** die Provider-Anfrage fehlschlaegt
- **THEN** gibt die API einen sanitisierten Fehler zurueck und protokolliert nur nicht-sensitive Diagnosedaten


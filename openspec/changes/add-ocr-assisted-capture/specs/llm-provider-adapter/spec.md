## ADDED Requirements

### Requirement: Serverseitige Provider-Konfiguration
Das System SHALL die OpenAI-kompatible Provider-Konfiguration ausschliesslich serverseitig verarbeiten.

#### Scenario: Browser laedt Anwendung
- **WHEN** der Browser die App startet
- **THEN** sind `LLM_API_KEY` und rohe Provider-Credentials nicht im Frontend-Bundle oder in API-Antworten enthalten

### Requirement: Einheitliche Request-Schnittstelle
Das System SHALL eine einheitliche interne Adapter-Schnittstelle fuer Text- und Vision-Requests bereitstellen.

#### Scenario: OCR und Erklaerungs-Feature teilen Provider
- **WHEN** unterschiedliche Feature-Services eine LLM-Anfrage stellen
- **THEN** nutzen sie dieselbe serverseitige Adapter-Schnittstelle fuer Transport, Timeout und Retry-Verhalten

### Requirement: Kontrolliertes Fehlerverhalten
Das System SHALL bei Provider-Fehlern strukturierte, benutzerverstaendliche Fehler liefern, ohne vertrauliche Provider-Details zu leaken.

#### Scenario: Upstream-Fehler beim Provider
- **WHEN** die Provider-Anfrage fehlschlaegt
- **THEN** gibt die API einen sanitisierten Fehler zurueck und protokolliert nur nicht-sensitive Diagnosedaten

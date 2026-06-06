## Context

Die bestehende App speichert Messwerte manuell und synchronisiert sie robust.  
OCR soll die Eingabe beschleunigen, darf aber keine unbestaetigten Werte persistieren.  
Provider-seitig wird eine OpenAI-kompatible API bevorzugt, wobei API-Keys strikt serverseitig bleiben.

## Goals / Non-Goals

**Goals:**

- Definieren eines robusten OCR-Assistenzflusses mit Nutzerbestaetigung.
- Definieren einer Provider-Abstraktion (`text`/`vision`) fuer spaetere Features.
- Definieren von Privacy- und Failover-Regeln.

**Non-Goals:**

- Keine direkte Produktions-Implementierung in diesem Change.
- Keine automatische Diagnose oder medizinische Empfehlung.
- Kein Versand von API-Keys oder Provider-Details an den Browser.

## Decisions

- OCR liefert strukturierte Kandidaten (`systolic`, `diastolic`, `pulse`, `confidence`, `ambiguities`) statt finaler Werte.
- Persistenz erfolgt nur nach expliziter Nutzeraktion auf einem bestaetigten Formular.
- Provider wird ueber serverseitige Konfiguration eingebunden:
  - `LLM_ENABLED`
  - `LLM_PRIMARY_BASE_URL`
  - `LLM_PRIMARY_API_KEY`
  - `LLM_PRIMARY_TEXT_MODEL`
  - `LLM_PRIMARY_VISION_MODEL`
  - `LLM_SECONDARY_BASE_URL`
  - `LLM_SECONDARY_API_KEY`
  - `LLM_SECONDARY_TEXT_MODEL`
  - `LLM_SECONDARY_VISION_MODEL`
  - `LLM_TIMEOUT_MS`
  - `LLM_MAX_RETRIES`
- Bei deaktiviertem/fehlendem Provider bleibt die bestehende manuelle Erfassung voll funktionsfaehig.
- Bildaufbewahrung ist standardmaessig aus; nur explizite Diagnose-/Debug-Modi duerfen retention aktivieren.

## Risks / Trade-offs

- Fehlklassifikation bei schlechter Bildqualitaet -> Kandidaten-UI mit Pflichtbestaetigung.
- Externer Datenabfluss an LLM-Provider -> Feature-Flag + serverseitiger Transport + klare Doku.
- Komplexere UX (Upload + Review) -> Fokus auf wenige, klare Schritte mit sofortiger Korrekturmoeglichkeit.
- Provider-Ausfaelle/Timeouts -> deterministischer Fehlerpfad mit manueller Fallback-Erfassung.

## Migration Plan

1. Provider-Abstraktion und Konfig-Validierung implementieren.
2. OCR-Endpunkt fuer Bildanalyse und strukturierte Kandidaten implementieren.
3. Frontend-Review-Flow implementieren (Upload -> Kandidaten -> Korrektur -> Save).
4. Telemetrie/Audit ohne sensible Payloads ergaenzen.
5. Rollout ueber Feature-Flag, standardmaessig deaktiviert.

Rollback: OCR-Feature deaktivieren (`LLM_ENABLED=false`) und OCR-Routen hinter Feature-Flag abschalten.

## Open Questions

- Welche Bildgroesse/Dateitypen werden initial erlaubt?
- Sollen Bilder temporaer in Object Storage liegen oder rein in-memory verarbeitet werden?
- Welche minimale Confidence soll als "unsicher" markiert werden?

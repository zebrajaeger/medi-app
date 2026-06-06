## Why

Das manuelle Abtippen von Messwerten aus Fotos ist fehleranfaellig und langsam.  
Die OCR-Erfassung soll deshalb als assistierter Schritt kommen, aber nur mit klarer Nutzerbestaetigung vor dem Speichern.

## What Changes

- Fuehrt einen OCR-assistierten Erfassungsfluss fuer Blutdruck/Puls-Fotos ein (Kandidaten statt Auto-Speicherung).
- Definiert eine serverseitige OpenAI-kompatible Provider-Abstraktion fuer Vision/Text-Requests.
- Definiert Konfiguration und Fallback-Verhalten bei deaktiviertem Provider.
- Definiert Datenschutzregeln fuer Bildverarbeitung und optionale Aufbewahrung.
- Definiert medizinisch sichere UX-Hinweise (keine Diagnose/Behandlungsempfehlung).

## Capabilities

### New Capabilities
- `ocr-assisted-capture`: Extrahiert Kandidatenwerte aus Messgeraet-Fotos und erzwingt Nutzerbestaetigung vor Persistenz.
- `llm-provider-adapter`: Stellt eine serverseitige OpenAI-kompatible Provider-Schnittstelle fuer OCR/Erklaerungen bereit.

### Modified Capabilities
- Keine.

## Impact

- Neue API-Endpunkte fuer OCR-Upload/Analyse (spaeter umzusetzen).
- Neue Service-Schicht fuer Provider-Adapter, Validierung und Timeouts.
- Neue UI fuer Foto-Upload, Kandidatenanzeige, manuelle Korrektur und finalen Save.
- Erweiterte Logging-/Audit-Informationen ohne Offenlegung von API-Keys.

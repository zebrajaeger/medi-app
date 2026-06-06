## Why

Die Anwendung soll Zusammenhaenge zwischen Ereignissen und Blutdruck veraendert sichtbar machen, ohne undurchsichtige Black-Box-Logik.  
Nutzer brauchen reproduzierbare, transparente Hinweise statt medizinischer Aussagen.

## What Changes

- Fuehrt deterministische/statistische Musteranalyse fuer Event-zu-Messwert-Zusammenhaenge ein.
- Definiert transparente Ergebnisobjekte mit Zeitfenster, Stichprobengroesse und Einschraenkungen.
- Definiert optionale LLM-Erklaerungen, die nur auf strukturierten Ergebnissen aufsetzen.
- Definiert Sicherheits-/UX-Regeln gegen medizinische Fehldeutung.

## Capabilities

### New Capabilities
- `pattern-detection-insights`: Erzeugt reproduzierbare Musterkandidaten aus strukturierten Daten.
- `llm-insight-explanations`: Optionaler serverseitiger Erklaerungsschritt auf Basis der berechneten Kandidaten.

### Modified Capabilities
- Keine.

## Impact

- Neue Analytics-Service-Layer fuer window-based Vergleiche und Baseline-Berechnungen.
- Neue API-Responses fuer Kandidaten, Unsicherheiten und Datengrundlage.
- Neue UI-Segmente fuer Insight-Listen, Detailansichten und klare Disclaimer.
- Optionale Nutzung des bereits definierten OpenAI-kompatiblen Provider-Adapters.

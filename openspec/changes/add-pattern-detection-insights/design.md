## Context

Aktuell zeigt die App Messwerte und Events zeitlich an, berechnet aber noch keine expliziten Musterkandidaten.  
Die Erweiterung soll robuste, nachvollziehbare Hinweise liefern, ohne medizinische Diagnosefunktion zu sein.

## Goals / Non-Goals

**Goals:**

- Deterministische/statistische Musterkandidaten definieren (z. B. Event-Fenster vs. Baseline).
- Transparenz pro Insight (Fenster, Stichprobe, Limitationen) erzwingen.
- Optionalen LLM-Erklaerungsschritt klar von der Kernberechnung trennen.

**Non-Goals:**

- Keine medizinischen Empfehlungen oder Therapiehinweise.
- Keine LLM-basierte Entscheidungslogik ohne strukturierte Berechnung.
- Keine produktive Implementierung in diesem Change.

## Decisions

- Musterkandidaten entstehen nur aus strukturierten Berechnungen (Zeitfenster, Durchschnittsdifferenzen, Sample Count, ggf. Ausreisserregeln).
- LLM-Erklaerungen sind rein optional und duerfen nur bestehende Kandidaten in Klartext zusammenfassen.
- Ohne konfigurierten Provider bleibt die deterministische Insight-Berechnung voll verfuegbar.
- Jede Insight enthaelt maschinenlesbare Transparenzfelder (Fensterdefinition, Anzahl Messwerte/Events, Baseline-Vergleich, Unsicherheit).
- UI markiert Insights als "Beobachtungen", nicht als Diagnose.

## Risks / Trade-offs

- Kleine Stichproben fuehren zu Scheinkorrelationen -> Mindest-Sample + sichtbare Unsicherheitsindikatoren.
- Missverstaendnis als medizinischer Rat -> deutliche Disclaimer + neutrale Sprache.
- Zusatzkomplexitaet in Analytics-Abfragen -> schrittweise Einfuehrung mit testbaren Teilberechnungen.
- Unterschiedliche Zeitzonen/Fenstergrenzen -> einheitliche Zeitnormalisierung vor Analyse.

## Migration Plan

1. Deterministische Insight-Berechnungen als separaten Service definieren.
2. API-Contract fuer Insight-Objekte mit Transparenzfeldern einfuehren.
3. UI fuer Insight-Liste und Detailansicht mit Disclaimer einfuehren.
4. Optionalen LLM-Erklaerungsendpunkt hinter Feature-Flag integrieren.
5. Auswertungstests mit bekannten Datensaetzen und Grenzfaellen erweitern.

Rollback: Insight-Endpoints/Features deaktivieren, bestehende Analytics-Ansicht unveraendert weiterlaufen lassen.

## Open Questions

- Welche Mindest-Stichprobe gilt initial pro Insight-Typ?
- Welche Event-Fenster (z. B. 1h, 2h, 4h, 8h) sind als Default sinnvoll?
- Welche Ausreisserregeln sollen standardmaessig aktiv sein?

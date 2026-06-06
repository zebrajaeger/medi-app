import type { AnalyticsPeriod } from "./healthRecordService.js";

export interface PatternInsightMetricSummary {
  avgSystolic: number | null;
  avgDiastolic: number | null;
  avgPulse: number | null;
}

export interface PatternInsightDeltaSummary {
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
}

export type PatternInsightUncertainty = "LOW" | "MEDIUM" | "HIGH";

export interface PatternInsightCandidate {
  id: string;
  period: AnalyticsPeriod;
  analysisRange: {
    from: string | null;
    to: string;
  };
  eventType: string;
  itemKey: string;
  value: number | null;
  unit: string | null;
  window: {
    startOffsetMinutes: number;
    endOffsetMinutes: number;
  };
  observation: string;
  baseline: PatternInsightMetricSummary;
  afterEvent: PatternInsightMetricSummary;
  delta: PatternInsightDeltaSummary;
  transparency: {
    eventCount: number;
    sampleCount: number;
    baselineSampleCount: number;
    outlierExcludedCount: number;
    overlapCount: number;
    uncertainty: PatternInsightUncertainty;
    limitations: string[];
  };
}

export interface PatternInsightSnapshot {
  period: AnalyticsPeriod;
  from: string | null;
  to: string;
  generatedAt: string;
  disclaimer: string;
  candidates: PatternInsightCandidate[];
}

interface ReadingPoint {
  id: string;
  measuredAt: Date;
  systolic: number;
  diastolic: number;
  pulse: number;
}

interface EventPoint {
  id: string;
  type: string;
  occurredAt: Date;
  itemKey: string;
  value: number | null;
  unit: string | null;
}

interface InsightConfig {
  windowMinutes: number;
  minimumBaselineSamples: number;
}

const DEFAULT_CONFIG: InsightConfig = {
  windowMinutes: 4 * 60,
  minimumBaselineSamples: 3,
};

const INSIGHT_DISCLAIMER =
  "Diese Beobachtungen zeigen nur statistische Zusammenhaenge in deinen eigenen Daten und sind keine medizinische Diagnose oder Behandlungsempfehlung.";

export class PatternInsightService {
  public constructor(private readonly config: InsightConfig = DEFAULT_CONFIG) {}

  public buildSnapshot(input: {
    period: AnalyticsPeriod;
    from: string | null;
    to: string;
    readings: unknown[];
    events: unknown[];
  }): PatternInsightSnapshot {
    const readings = input.readings.map(parseReading).filter((item): item is ReadingPoint => item !== null);
    const events = input.events.map(parseEvent).filter((item): item is EventPoint => item !== null);
    const { filteredReadings, outlierExcludedCount } = filterReadingOutliers(readings);
    const baseline = summarizeMetrics(filteredReadings);

    if (!events.length || !filteredReadings.length || baseline.sampleCount < this.config.minimumBaselineSamples) {
      return {
        period: input.period,
        from: input.from,
        to: input.to,
        generatedAt: new Date().toISOString(),
        disclaimer: INSIGHT_DISCLAIMER,
        candidates: [],
      };
    }

    const buckets = new Map<
      string,
      {
        eventType: string;
        itemKey: string;
        value: number | null;
        unit: string | null;
        eventIds: Set<string>;
        readingIds: string[];
        overlapCount: number;
      }
    >();

    for (const event of events) {
      const signature = getEventSignature(event);
      const bucket = buckets.get(signature) ?? {
        eventType: event.type,
        itemKey: event.itemKey,
        value: event.value,
        unit: event.unit,
        eventIds: new Set<string>(),
        readingIds: [],
        overlapCount: 0,
      };

      bucket.eventIds.add(event.id);

      for (const reading of filteredReadings) {
        const offsetMs = reading.measuredAt.getTime() - event.occurredAt.getTime();
        if (offsetMs < 0 || offsetMs > this.config.windowMinutes * 60_000) {
          continue;
        }
        if (bucket.readingIds.includes(reading.id)) {
          bucket.overlapCount += 1;
          continue;
        }
        bucket.readingIds.push(reading.id);
      }

      buckets.set(signature, bucket);
    }

    const candidates = Array.from(buckets.values())
      .map((bucket) => {
        const matchedReadings = filteredReadings.filter((reading) => bucket.readingIds.includes(reading.id));
        if (!matchedReadings.length) {
          return null;
        }

        const afterEvent = summarizeMetrics(matchedReadings);
        const delta = {
          systolic: calculateDelta(afterEvent.summary.avgSystolic, baseline.summary.avgSystolic),
          diastolic: calculateDelta(afterEvent.summary.avgDiastolic, baseline.summary.avgDiastolic),
          pulse: calculateDelta(afterEvent.summary.avgPulse, baseline.summary.avgPulse),
        } satisfies PatternInsightDeltaSummary;
        const uncertainty = determineUncertaintyLevel(
          bucket.eventIds.size,
          afterEvent.sampleCount,
          baseline.sampleCount,
        );
        const limitations = buildLimitations({
          eventCount: bucket.eventIds.size,
          sampleCount: afterEvent.sampleCount,
          baselineSampleCount: baseline.sampleCount,
          outlierExcludedCount,
          overlapCount: bucket.overlapCount,
        });
        const observation = buildObservationText({
          eventType: bucket.eventType,
          itemKey: bucket.itemKey,
          value: bucket.value,
          unit: bucket.unit,
          deltaSystolic: delta.systolic,
        });

        return {
          id: buildCandidateId(
            input.period,
            bucket.eventType,
            bucket.itemKey,
            bucket.value,
            bucket.unit,
            this.config.windowMinutes,
          ),
          period: input.period,
          analysisRange: {
            from: input.from,
            to: input.to,
          },
          eventType: bucket.eventType,
          itemKey: bucket.itemKey,
          value: bucket.value,
          unit: bucket.unit,
          window: {
            startOffsetMinutes: 0,
            endOffsetMinutes: this.config.windowMinutes,
          },
          observation,
          baseline: baseline.summary,
          afterEvent: afterEvent.summary,
          delta,
          transparency: {
            eventCount: bucket.eventIds.size,
            sampleCount: afterEvent.sampleCount,
            baselineSampleCount: baseline.sampleCount,
            outlierExcludedCount,
            overlapCount: bucket.overlapCount,
            uncertainty,
            limitations,
          },
        } satisfies PatternInsightCandidate;
      })
      .filter((item): item is PatternInsightCandidate => item !== null)
      .sort((a, b) => {
        const left = Math.abs(a.delta.systolic ?? 0);
        const right = Math.abs(b.delta.systolic ?? 0);
        if (right !== left) {
          return right - left;
        }
        return b.transparency.sampleCount - a.transparency.sampleCount;
      });

    return {
      period: input.period,
      from: input.from,
      to: input.to,
      generatedAt: new Date().toISOString(),
      disclaimer: INSIGHT_DISCLAIMER,
      candidates,
    };
  }

  public findCandidate(snapshot: PatternInsightSnapshot, candidateId: string): PatternInsightCandidate | null {
    return snapshot.candidates.find((candidate) => candidate.id === candidateId) ?? null;
  }
}

function parseReading(input: unknown): ReadingPoint | null {
  if (!input || typeof input !== "object") {
    return null;
  }

  const id = readStringField(input, "id");
  const measuredAt = readDateField(input, "measuredAt");
  const systolic = readNumericField(input, "systolic");
  const diastolic = readNumericField(input, "diastolic");
  const pulse = readNumericField(input, "pulse");

  if (!id || !measuredAt || systolic === null || diastolic === null || pulse === null) {
    return null;
  }

  return {
    id,
    measuredAt,
    systolic,
    diastolic,
    pulse,
  };
}

function parseEvent(input: unknown): EventPoint | null {
  if (!input || typeof input !== "object") {
    return null;
  }

  const id = readStringField(input, "id");
  const type = readStringField(input, "type");
  const occurredAt = readDateField(input, "occurredAt");
  const payload = readObjectField(input, "payload");
  const itemKey = payload ? readStringField(payload, "itemKey") : null;
  const value = payload ? readNumericField(payload, "value") : null;
  const unitRaw = payload ? readStringField(payload, "unit") : null;
  const unit = unitRaw && unitRaw.trim().length > 0 ? unitRaw.trim() : null;

  if (!id || !type || !occurredAt || !itemKey) {
    return null;
  }

  return {
    id,
    type,
    occurredAt,
    itemKey,
    value,
    unit,
  };
}

function readStringField(source: unknown, key: string): string | null {
  if (!source || typeof source !== "object") {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readDateField(source: unknown, key: string): Date | null {
  const value = readStringField(source, key);
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function readNumericField(source: unknown, key: string): number | null {
  if (!source || typeof source !== "object") {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function readObjectField(source: unknown, key: string): Record<string, unknown> | null {
  if (!source || typeof source !== "object") {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function summarizeMetrics(readings: ReadingPoint[]): {
  sampleCount: number;
  summary: PatternInsightMetricSummary;
} {
  if (!readings.length) {
    return {
      sampleCount: 0,
      summary: {
        avgSystolic: null,
        avgDiastolic: null,
        avgPulse: null,
      },
    };
  }

  return {
    sampleCount: readings.length,
    summary: {
      avgSystolic: average(readings.map((reading) => reading.systolic)),
      avgDiastolic: average(readings.map((reading) => reading.diastolic)),
      avgPulse: average(readings.map((reading) => reading.pulse)),
    },
  };
}

function average(values: number[]): number | null {
  if (!values.length) {
    return null;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function calculateDelta(after: number | null, baseline: number | null): number | null {
  if (after === null || baseline === null) {
    return null;
  }
  return after - baseline;
}

function determineUncertaintyLevel(
  eventCount: number,
  sampleCount: number,
  baselineSampleCount: number,
): PatternInsightUncertainty {
  if (eventCount < 2 || sampleCount < 3 || baselineSampleCount < 5) {
    return "HIGH";
  }
  if (eventCount < 4 || sampleCount < 6 || baselineSampleCount < 10) {
    return "MEDIUM";
  }
  return "LOW";
}

function buildLimitations(input: {
  eventCount: number;
  sampleCount: number;
  baselineSampleCount: number;
  outlierExcludedCount: number;
  overlapCount: number;
}): string[] {
  const limitations: string[] = [];
  if (input.eventCount < 2) {
    limitations.push("Weniger als zwei Ereignisse im Zeitraum.");
  }
  if (input.sampleCount < 3) {
    limitations.push("Weniger als drei passende Messwerte im Analysefenster.");
  }
  if (input.baselineSampleCount < 5) {
    limitations.push("Baseline basiert auf weniger als fuenf Messwerten.");
  }
  if (input.outlierExcludedCount > 0) {
    limitations.push(`${input.outlierExcludedCount} Ausreisser wurden fuer die Berechnung entfernt.`);
  }
  if (input.overlapCount > 0) {
    limitations.push("Einzelne Messwerte lagen in mehreren Ereignisfenstern.");
  }
  if (!limitations.length) {
    limitations.push("Beobachtung basiert auf den vorhandenen Eigenmessungen im gewaehlten Zeitraum.");
  }
  return limitations;
}

function buildObservationText(input: {
  eventType: string;
  itemKey: string;
  value: number | null;
  unit: string | null;
  deltaSystolic: number | null;
}): string {
  const eventLabelParts = [`${input.eventType}/${input.itemKey}`];
  if (input.value !== null) {
    eventLabelParts.push(`${input.value}${input.unit ? ` ${input.unit}` : ""}`);
  }
  const eventLabel = eventLabelParts.join(" ");

  if (input.deltaSystolic === null) {
    return `Nach '${eventLabel}' liegen keine ausreichenden Werte fuer einen systolischen Vergleich vor.`;
  }

  const rounded = Math.abs(input.deltaSystolic).toFixed(1);
  if (input.deltaSystolic > 0) {
    return `Nach '${eventLabel}' lagen systolische Werte im Mittel um ${rounded} mmHg ueber der Zeitraum-Baseline.`;
  }
  if (input.deltaSystolic < 0) {
    return `Nach '${eventLabel}' lagen systolische Werte im Mittel um ${rounded} mmHg unter der Zeitraum-Baseline.`;
  }
  return `Nach '${eventLabel}' lagen systolische Werte im Mittel auf Baseline-Niveau.`;
}

function getEventSignature(event: EventPoint): string {
  return `${event.type}|${event.itemKey}|${event.value ?? "na"}|${event.unit ?? "na"}`;
}

function buildCandidateId(
  period: AnalyticsPeriod,
  eventType: string,
  itemKey: string,
  value: number | null,
  unit: string | null,
  windowMinutes: number,
): string {
  return [period, eventType, itemKey, value ?? "na", unit ?? "na", windowMinutes].join("|");
}

function filterReadingOutliers(readings: ReadingPoint[]): {
  filteredReadings: ReadingPoint[];
  outlierExcludedCount: number;
} {
  if (readings.length < 6) {
    return {
      filteredReadings: readings,
      outlierExcludedCount: 0,
    };
  }

  const sortedSystolic = readings.map((reading) => reading.systolic).sort((a, b) => a - b);
  const q1 = quantile(sortedSystolic, 0.25);
  const q3 = quantile(sortedSystolic, 0.75);
  const iqr = q3 - q1;
  if (!Number.isFinite(iqr) || iqr <= 0) {
    return {
      filteredReadings: readings,
      outlierExcludedCount: 0,
    };
  }

  const lowerBound = q1 - 1.5 * iqr;
  const upperBound = q3 + 1.5 * iqr;
  const filtered = readings.filter(
    (reading) => reading.systolic >= lowerBound && reading.systolic <= upperBound,
  );
  if (filtered.length < 3) {
    return {
      filteredReadings: readings,
      outlierExcludedCount: 0,
    };
  }

  return {
    filteredReadings: filtered,
    outlierExcludedCount: readings.length - filtered.length,
  };
}

function quantile(sortedValues: number[], q: number): number {
  if (!sortedValues.length) {
    return 0;
  }
  const index = (sortedValues.length - 1) * q;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  if (upper >= sortedValues.length) {
    return sortedValues[sortedValues.length - 1]!;
  }
  return sortedValues[lower]! * (1 - weight) + sortedValues[upper]! * weight;
}


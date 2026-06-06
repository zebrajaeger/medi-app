import { describe, expect, it } from "vitest";
import { PatternInsightService } from "../src/services/patternInsightService.js";

describe("PatternInsightService", () => {
  it("builds deterministic insight candidates with transparency metadata", () => {
    const service = new PatternInsightService();
    const snapshot = service.buildSnapshot({
      period: "week",
      from: "2026-06-01T00:00:00.000Z",
      to: "2026-06-07T00:00:00.000Z",
      readings: [
        { id: "r1", measuredAt: "2026-06-02T07:00:00.000Z", systolic: 121, diastolic: 79, pulse: 69 },
        { id: "r2", measuredAt: "2026-06-02T09:00:00.000Z", systolic: 119, diastolic: 77, pulse: 68 },
        { id: "r3", measuredAt: "2026-06-03T07:00:00.000Z", systolic: 122, diastolic: 80, pulse: 70 },
        { id: "r4", measuredAt: "2026-06-03T08:30:00.000Z", systolic: 143, diastolic: 89, pulse: 80 },
        { id: "r5", measuredAt: "2026-06-04T07:00:00.000Z", systolic: 120, diastolic: 78, pulse: 69 },
        { id: "r6", measuredAt: "2026-06-04T08:20:00.000Z", systolic: 141, diastolic: 88, pulse: 79 },
      ],
      events: [
        {
          id: "e1",
          type: "koffein",
          occurredAt: "2026-06-03T08:00:00.000Z",
          payload: { itemKey: "espresso", value: 2, unit: "Tassen" },
        },
        {
          id: "e2",
          type: "koffein",
          occurredAt: "2026-06-04T08:00:00.000Z",
          payload: { itemKey: "espresso", value: 2, unit: "Tassen" },
        },
      ],
    });

    expect(snapshot.candidates.length).toBeGreaterThan(0);
    const candidate = snapshot.candidates[0]!;
    expect(candidate).toMatchObject({
      period: "week",
      eventType: "koffein",
      itemKey: "espresso",
      window: {
        startOffsetMinutes: 0,
        endOffsetMinutes: 240,
      },
      transparency: {
        eventCount: 2,
        sampleCount: 2,
      },
    });
    expect(candidate.delta.systolic).not.toBeNull();
    expect(candidate.observation.toLowerCase()).toContain("baseline");
    expect(snapshot.disclaimer.toLowerCase()).toContain("keine medizinische diagnose");
  });

  it("applies outlier rule and marks high uncertainty for small samples", () => {
    const service = new PatternInsightService();
    const snapshot = service.buildSnapshot({
      period: "month",
      from: "2026-05-01T00:00:00.000Z",
      to: "2026-05-31T23:59:59.000Z",
      readings: [
        { id: "r1", measuredAt: "2026-05-10T06:00:00.000Z", systolic: 118, diastolic: 76, pulse: 65 },
        { id: "r2", measuredAt: "2026-05-10T07:00:00.000Z", systolic: 119, diastolic: 77, pulse: 66 },
        { id: "r3", measuredAt: "2026-05-11T06:00:00.000Z", systolic: 117, diastolic: 75, pulse: 64 },
        { id: "r4", measuredAt: "2026-05-11T07:00:00.000Z", systolic: 121, diastolic: 78, pulse: 67 },
        { id: "r5", measuredAt: "2026-05-12T06:00:00.000Z", systolic: 120, diastolic: 79, pulse: 68 },
        { id: "r6", measuredAt: "2026-05-12T07:00:00.000Z", systolic: 255, diastolic: 132, pulse: 92 },
        { id: "r7", measuredAt: "2026-05-12T08:20:00.000Z", systolic: 128, diastolic: 84, pulse: 74 },
      ],
      events: [
        {
          id: "e1",
          type: "sport",
          occurredAt: "2026-05-12T08:00:00.000Z",
          payload: { itemKey: "laufband", value: 15, unit: "Minuten" },
        },
      ],
    });

    expect(snapshot.candidates.length).toBe(1);
    const candidate = snapshot.candidates[0]!;
    expect(candidate.transparency.uncertainty).toBe("HIGH");
    expect(candidate.transparency.limitations.join(" ")).toContain("Weniger als zwei Ereignisse");
    expect(candidate.transparency.limitations.join(" ")).toContain("Ausreisser");
    expect(candidate.transparency.outlierExcludedCount).toBeGreaterThan(0);
  });
});


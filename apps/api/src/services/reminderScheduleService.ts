import type { ReminderSettingsPayload, ReminderWeekday } from "./reminderSettingsService.js";

export interface ReminderScheduleItem {
  scheduledAt: string;
  weekday: ReminderWeekday;
  localTime: string;
}

const WEEKDAY_KEYS: ReminderWeekday[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export class ReminderScheduleService {
  public generateSchedule(
    userId: string,
    settings: ReminderSettingsPayload,
    options?: { days?: number; now?: Date },
  ): ReminderScheduleItem[] {
    if (!settings.enabled) {
      return [];
    }

    const days = clampDays(options?.days ?? 7);
    if (!settings.allowedDays.length) {
      return [];
    }

    const now = options?.now ?? new Date();
    const fromDate = new Date(now);
    fromDate.setHours(0, 0, 0, 0);

    const windowStart = timeToMinutes(settings.windowStart);
    const windowEnd = timeToMinutes(settings.windowEnd);
    if (windowStart >= windowEnd) {
      return [];
    }

    const quietStart = timeToMinutes(settings.quietStart);
    const quietEnd = timeToMinutes(settings.quietEnd);
    const frequency = clampFrequency(settings.frequencyPerDay);

    const items: ReminderScheduleItem[] = [];
    for (let offset = 0; offset < days; offset += 1) {
      const dayDate = new Date(fromDate);
      dayDate.setDate(fromDate.getDate() + offset);
      const weekday = toReminderWeekday(dayDate);
      if (!settings.allowedDays.includes(weekday)) {
        continue;
      }

      const availableMinutes = collectAvailableMinutes(
        windowStart,
        windowEnd,
        settings.quietHoursEnabled,
        quietStart,
        quietEnd,
      );
      if (!availableMinutes.length) {
        continue;
      }

      const countForDay = Math.min(frequency, availableMinutes.length);
      const rng = createSeededRng(`${userId}|${dayDate.toISOString().slice(0, 10)}`);
      const selectedMinutes = pickRandomizedMinutes(availableMinutes, countForDay, rng).sort((a, b) => a - b);

      for (const minutes of selectedMinutes) {
        const scheduled = new Date(dayDate);
        scheduled.setMinutes(minutes, 0, 0);
        items.push({
          scheduledAt: scheduled.toISOString(),
          weekday,
          localTime: minutesToTime(minutes),
        });
      }
    }

    return items.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }
}

function clampDays(value: number): number {
  if (!Number.isFinite(value)) {
    return 7;
  }
  const rounded = Math.floor(value);
  if (rounded < 1) {
    return 1;
  }
  if (rounded > 14) {
    return 14;
  }
  return rounded;
}

function clampFrequency(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  const rounded = Math.floor(value);
  if (rounded < 1) {
    return 1;
  }
  if (rounded > 12) {
    return 12;
  }
  return rounded;
}

function toReminderWeekday(date: Date): ReminderWeekday {
  return WEEKDAY_KEYS[date.getDay()]!;
}

function timeToMinutes(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    return 0;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesToTime(value: number): string {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.floor(value)));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function collectAvailableMinutes(
  windowStart: number,
  windowEnd: number,
  quietHoursEnabled: boolean,
  quietStart: number,
  quietEnd: number,
): number[] {
  const values: number[] = [];
  for (let minute = windowStart; minute < windowEnd; minute += 1) {
    if (quietHoursEnabled && isInQuietRange(minute, quietStart, quietEnd)) {
      continue;
    }
    values.push(minute);
  }
  return values;
}

function isInQuietRange(minute: number, quietStart: number, quietEnd: number): boolean {
  if (quietStart === quietEnd) {
    return false;
  }

  if (quietStart < quietEnd) {
    return minute >= quietStart && minute < quietEnd;
  }

  return minute >= quietStart || minute < quietEnd;
}

function pickRandomizedMinutes(
  sourceMinutes: number[],
  count: number,
  random: () => number,
): number[] {
  const selected: number[] = [];
  const usedValues = new Set<number>();
  const bucketSize = sourceMinutes.length / count;

  for (let index = 0; index < count; index += 1) {
    const bucketStart = Math.floor(index * bucketSize);
    const bucketEnd = Math.max(bucketStart + 1, Math.floor((index + 1) * bucketSize));
    let candidateIndex = bucketStart + Math.floor(random() * (bucketEnd - bucketStart));
    if (candidateIndex >= sourceMinutes.length) {
      candidateIndex = sourceMinutes.length - 1;
    }

    let candidate = sourceMinutes[candidateIndex]!;
    if (usedValues.has(candidate)) {
      let foundAlternative = false;
      for (let scan = bucketStart; scan < bucketEnd && scan < sourceMinutes.length; scan += 1) {
        const alternative = sourceMinutes[scan]!;
        if (!usedValues.has(alternative)) {
          candidate = alternative;
          foundAlternative = true;
          break;
        }
      }
      if (!foundAlternative) {
        for (const alternative of sourceMinutes) {
          if (!usedValues.has(alternative)) {
            candidate = alternative;
            break;
          }
        }
      }
    }

    usedValues.add(candidate);
    selected.push(candidate);
  }

  return selected;
}

function createSeededRng(seed: string): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

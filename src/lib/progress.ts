export type DayStat = { day: string; seconds: number; sessions: number; avg_score: number };

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function previousDay(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  return dayKey(new Date(year ?? 0, (month ?? 1) - 1, (day ?? 1) - 1));
}

/**
 * Days in a row with at least one session. The streak stays alive through today:
 * it counts back from today, or from yesterday when today has no session yet.
 */
export function computeStreak(activeDays: string[], today: string): number {
  const days = new Set(activeDays);
  let cursor = days.has(today) ? today : previousDay(today);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = previousDay(cursor);
  }
  return streak;
}

/** The last `count` days ending today, oldest first, with empty days filled in. */
export function lastDays(stats: DayStat[], today: string, count: number): DayStat[] {
  const byDay = new Map(stats.map((stat) => [stat.day, stat]));
  const result: DayStat[] = [];
  let cursor = today;
  for (let index = 0; index < count; index++) {
    result.unshift(byDay.get(cursor) ?? { day: cursor, seconds: 0, sessions: 0, avg_score: 0 });
    cursor = previousDay(cursor);
  }
  return result;
}

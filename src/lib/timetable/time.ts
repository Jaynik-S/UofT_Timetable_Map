import type { DayName } from "./types";

const DAY_NAMES: Record<number, DayName> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday"
};

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
}

export function millisOfDayToTime(millisofday: number): { time: string; minutes: number } {
  const minutes = Math.floor(millisofday / 60_000);

  return {
    time: formatMinutes(minutes),
    minutes
  };
}

export function dayNumberToName(day: number | null | undefined): DayName | null {
  if (day === null || day === undefined) {
    return null;
  }

  return DAY_NAMES[day] ?? null;
}

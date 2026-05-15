"use client";

import { useMemo } from "react";
import { layoutOverlappingLectures } from "../lib/timetable/overlapLayout";
import type { DayName, LectureMeeting } from "../lib/timetable/types";
import { ScheduleBlock } from "./ScheduleBlock";

const DAYS: DayName[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const HOURS = Array.from({ length: 13 }, (_, index) => 9 + index);

type WeeklyRoomCalendarProps = {
  lectures: LectureMeeting[];
  selectedBuilding: string;
  isLoading: boolean;
  error: string | null;
};

function formatHour(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const normalized = hour % 12 === 0 ? 12 : hour % 12;
  return `${normalized}:00 ${period}`;
}

export function WeeklyRoomCalendar({
  lectures,
  selectedBuilding,
  isLoading,
  error
}: WeeklyRoomCalendarProps) {
  const lecturesByDay = useMemo(() => {
    const map = new Map<DayName, ReturnType<typeof layoutOverlappingLectures>>();

    for (const day of DAYS) {
      map.set(
        day,
        layoutOverlappingLectures(lectures.filter((lecture) => lecture.day === day))
      );
    }

    return map;
  }, [lectures]);

  if (!selectedBuilding) {
    return (
      <section className="border border-dashed border-[var(--line)] bg-[var(--panel)] p-8 text-sm text-[var(--muted)]">
        Select a building to load the weekly timetable.
      </section>
    );
  }

  if (error) {
    return (
      <section className="border border-red-200 bg-red-50 p-8 text-sm text-red-800">
        {error}
      </section>
    );
  }

  return (
    <section className="overflow-x-auto border border-[var(--line)] bg-[var(--panel)]">
      <div className="min-w-[980px]">
        <div className="grid grid-cols-[72px_repeat(5,minmax(160px,1fr))] border-b border-[var(--line)] bg-[oklch(0.96_0.008_95)]">
          <div className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Time</div>
          {DAYS.map((day) => (
            <div key={day} className="border-l border-[var(--line)] px-3 py-3 text-sm font-semibold">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-[72px_repeat(5,minmax(160px,1fr))]">
          <div className="relative h-[960px] border-r border-[var(--line)]">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[11px] text-[var(--muted)]"
                style={{ top: `${((hour - 9) / 12) * 100}%` }}
              >
                {formatHour(hour)}
              </div>
            ))}
          </div>

          {DAYS.map((day) => {
            const items = lecturesByDay.get(day) ?? [];

            return (
              <div key={day} className="relative h-[960px] border-l border-[var(--line)]">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 border-t border-[oklch(0.9_0.01_255)]"
                    style={{ top: `${((hour - 9) / 12) * 100}%` }}
                  />
                ))}

                {isLoading ? (
                  <div className="absolute inset-x-4 top-6 text-sm text-[var(--muted)]">Loading schedule...</div>
                ) : items.length === 0 ? (
                  <div className="absolute inset-x-4 top-6 text-sm text-[var(--muted)]">
                    No lectures match these filters.
                  </div>
                ) : (
                  items.map((item) => (
                    <ScheduleBlock
                      key={`${item.lecture.fullCourseCode}-${item.lecture.lectureSection}-${item.lecture.day}-${item.lecture.startMinutes}-${item.lecture.sessionCode}`}
                      item={item}
                    />
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

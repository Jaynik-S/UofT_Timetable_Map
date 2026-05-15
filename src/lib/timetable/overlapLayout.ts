import type { LaidOutLecture, LectureMeeting } from "./types";

const VISIBLE_START_MINUTES = 9 * 60;
const VISIBLE_END_MINUTES = 21 * 60;
const VISIBLE_DURATION = VISIBLE_END_MINUTES - VISIBLE_START_MINUTES;

function byStartThenEnd(a: LectureMeeting, b: LectureMeeting): number {
  return a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes || a.fullCourseCode.localeCompare(b.fullCourseCode);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function layoutGroup(group: LectureMeeting[]): LaidOutLecture[] {
  const sorted = [...group].sort(byStartThenEnd);
  const columnEnds: number[] = [];
  const assignments = new Map<LectureMeeting, number>();

  for (const lecture of sorted) {
    let column = columnEnds.findIndex((end) => end <= lecture.startMinutes);

    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(lecture.endMinutes);
    } else {
      columnEnds[column] = lecture.endMinutes;
    }

    assignments.set(lecture, column);
  }

  const columnCount = Math.max(columnEnds.length, 1);

  return sorted.map((lecture) => {
    const visibleStart = clamp(lecture.startMinutes, VISIBLE_START_MINUTES, VISIBLE_END_MINUTES);
    const visibleEnd = clamp(lecture.endMinutes, VISIBLE_START_MINUTES, VISIBLE_END_MINUTES);
    const overlapColumn = assignments.get(lecture) ?? 0;
    const widthPercent = 100 / columnCount;

    return {
      lecture,
      overlapColumn,
      overlapColumnCount: columnCount,
      topPercent: ((visibleStart - VISIBLE_START_MINUTES) / VISIBLE_DURATION) * 100,
      heightPercent: Math.max(((visibleEnd - visibleStart) / VISIBLE_DURATION) * 100, 1.25),
      leftPercent: overlapColumn * widthPercent,
      widthPercent,
      startsBeforeVisibleRange: lecture.startMinutes < VISIBLE_START_MINUTES,
      endsAfterVisibleRange: lecture.endMinutes > VISIBLE_END_MINUTES
    };
  });
}

export function layoutOverlappingLectures(lectures: LectureMeeting[]): LaidOutLecture[] {
  const sorted = [...lectures].sort(byStartThenEnd);
  const output: LaidOutLecture[] = [];
  let group: LectureMeeting[] = [];
  let groupEnd = 0;

  for (const lecture of sorted) {
    if (group.length === 0) {
      group = [lecture];
      groupEnd = lecture.endMinutes;
      continue;
    }

    if (lecture.startMinutes < groupEnd) {
      group.push(lecture);
      groupEnd = Math.max(groupEnd, lecture.endMinutes);
      continue;
    }

    output.push(...layoutGroup(group));
    group = [lecture];
    groupEnd = lecture.endMinutes;
  }

  if (group.length > 0) {
    output.push(...layoutGroup(group));
  }

  return output;
}

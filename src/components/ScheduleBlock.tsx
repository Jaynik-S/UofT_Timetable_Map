import { getCourseColor } from "../lib/timetable/colors";
import type { LaidOutLecture } from "../lib/timetable/types";

type ScheduleBlockProps = {
  item: LaidOutLecture;
};

export function ScheduleBlock({ item }: ScheduleBlockProps) {
  const color = getCourseColor(item.lecture.fullCourseCode || item.lecture.courseCode);

  return (
    <article
      className="absolute overflow-hidden rounded-md border px-2 py-1 text-[11px] leading-tight shadow-sm"
      style={{
        top: `${item.topPercent}%`,
        height: `${item.heightPercent}%`,
        left: `calc(${item.leftPercent}% + 2px)`,
        width: `calc(${item.widthPercent}% - 4px)`,
        backgroundColor: color.background,
        borderColor: color.border,
        color: color.text
      }}
      title={`${item.lecture.fullCourseCode} ${item.lecture.lectureSection} ${item.lecture.startTime}-${item.lecture.endTime}`}
    >
      <div className="flex items-start justify-between gap-1">
        <strong className="truncate text-[12px] font-semibold">{item.lecture.fullCourseCode}</strong>
        {(item.startsBeforeVisibleRange || item.endsAfterVisibleRange) && (
          <span className="shrink-0 rounded bg-black/10 px-1 text-[10px]">clamped</span>
        )}
      </div>
      <div className="truncate">{item.lecture.lectureSection}</div>
      <div className="truncate">{item.lecture.professorName}</div>
      <div className="truncate">
        {item.lecture.startTime}-{item.lecture.endTime}
      </div>
      <div className="truncate">{item.lecture.location || item.lecture.buildingCode}</div>
    </article>
  );
}

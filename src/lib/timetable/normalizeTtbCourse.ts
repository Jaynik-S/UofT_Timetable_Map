import { buildLocation, extractCatalogCourseCode, inferTermFromSessionCode } from "./location";
import { dayNumberToName, millisOfDayToTime } from "./time";
import type {
  LectureMeeting,
  NormalizeContext,
  NormalizeResult,
  RawTtbCourse,
  RawTtbInstructor,
  RawTtbMeetingTime,
  RawTtbSection,
  SkipReason,
  SkippedRecord
} from "./types";
import {
  isCancelledSection,
  isInPersonSection,
  isLectureSection,
  isTbaSection
} from "./validation";

function normalizeCourseTitle(course: RawTtbCourse): string {
  return course.title ?? course.name ?? "";
}

function normalizeFullCourseCode(course: RawTtbCourse): string {
  return course.code ?? "";
}

function normalizeCourseSessionCode(course: RawTtbCourse): string {
  return course.sectionCode ?? "";
}

function normalizeSectionName(section: RawTtbSection): string {
  return section.name ?? "";
}

function normalizeInstructor(instructor: RawTtbInstructor): string {
  const firstLast = [instructor.firstName, instructor.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  return firstLast || instructor.displayName?.trim() || instructor.name?.trim() || "";
}

function normalizeProfessorName(section: RawTtbSection): string {
  const names = section.instructors?.map(normalizeInstructor).filter(Boolean) ?? [];
  return names.length > 0 ? names.join("; ") : "TBA";
}

function makeSkippedRecord(
  course: RawTtbCourse,
  section: RawTtbSection,
  reason: SkipReason,
  meeting: RawTtbMeetingTime | null = null,
  details?: string
): SkippedRecord {
  const fullCourseCode = normalizeFullCourseCode(course);

  return {
    reason,
    courseCode: extractCatalogCourseCode(fullCourseCode),
    fullCourseCode,
    courseTitle: normalizeCourseTitle(course),
    lectureSection: normalizeSectionName(section),
    sessionCode: meeting?.sessionCode ?? null,
    details
  };
}

function sectionLevelSkipReason(section: RawTtbSection): SkipReason | null {
  if (!isLectureSection(section)) {
    return "non-lecture section";
  }

  if (isCancelledSection(section)) {
    return "cancelled section";
  }

  if (isTbaSection(section)) {
    return "TBA section";
  }

  if (!isInPersonSection(section)) {
    return "non-in-person section";
  }

  if (!section.meetingTimes || section.meetingTimes.length === 0) {
    return "no meeting times";
  }

  return null;
}

function normalizeMeeting(
  course: RawTtbCourse,
  context: NormalizeContext,
  section: RawTtbSection,
  meeting: RawTtbMeetingTime
): { lecture: LectureMeeting | null; skipped: SkippedRecord | null; emptyRoomNumber: boolean } {
  if (!meeting.building) {
    return {
      lecture: null,
      skipped: makeSkippedRecord(course, section, "missing building", meeting),
      emptyRoomNumber: false
    };
  }

  const location = buildLocation(meeting.building);

  if (!location.buildingCode) {
    return {
      lecture: null,
      skipped: makeSkippedRecord(course, section, "missing building code", meeting),
      emptyRoomNumber: false
    };
  }

  const day = dayNumberToName(meeting.start?.day);

  if (!day) {
    return {
      lecture: null,
      skipped: makeSkippedRecord(course, section, "invalid day", meeting),
      emptyRoomNumber: false
    };
  }

  if (meeting.start?.millisofday === null || meeting.start?.millisofday === undefined || meeting.end?.millisofday === null || meeting.end?.millisofday === undefined) {
    return {
      lecture: null,
      skipped: makeSkippedRecord(course, section, "missing start/end time", meeting),
      emptyRoomNumber: false
    };
  }

  const start = millisOfDayToTime(meeting.start.millisofday);
  const end = millisOfDayToTime(meeting.end.millisofday);

  if (end.minutes <= start.minutes) {
    return {
      lecture: null,
      skipped: makeSkippedRecord(course, section, "end before start", meeting),
      emptyRoomNumber: false
    };
  }

  const fullCourseCode = normalizeFullCourseCode(course);
  const sessionCode = meeting.sessionCode ?? "";
  const warnings = location.hasEmptyRoomNumber ? ["empty roomNumber"] : [];

  return {
    lecture: {
      courseCode: extractCatalogCourseCode(fullCourseCode),
      courseSessionCode: normalizeCourseSessionCode(course),
      fullCourseCode,
      courseTitle: normalizeCourseTitle(course),
      lectureSection: normalizeSectionName(section),
      professorName: normalizeProfessorName(section),
      day,
      startTime: start.time,
      endTime: end.time,
      startMinutes: start.minutes,
      endMinutes: end.minutes,
      location: location.location,
      buildingCode: location.buildingCode,
      roomNumber: location.roomNumber,
      buildingName: location.buildingName,
      sessionCode,
      term: inferTermFromSessionCode(sessionCode),
      facultyDivision: context.facultyDivision,
      academicSession: context.academicSession,
      warnings
    },
    skipped: null,
    emptyRoomNumber: location.hasEmptyRoomNumber
  };
}

export function normalizeTtbCourse(
  course: RawTtbCourse,
  context: NormalizeContext,
  sectionOverride?: RawTtbSection
): NormalizeResult {
  const lectures: LectureMeeting[] = [];
  const skipped: SkippedRecord[] = [];
  let meetingsWithEmptyRoomNumber = 0;
  const sections = sectionOverride ? [sectionOverride] : course.sections ?? [];

  for (const section of sections) {
    const skipReason = sectionLevelSkipReason(section);

    if (skipReason) {
      skipped.push(makeSkippedRecord(course, section, skipReason));
      continue;
    }

    for (const meeting of section.meetingTimes ?? []) {
      const result = normalizeMeeting(course, context, section, meeting);

      if (result.lecture) {
        lectures.push(result.lecture);
      }

      if (result.skipped) {
        skipped.push(result.skipped);
      }

      if (result.emptyRoomNumber) {
        meetingsWithEmptyRoomNumber += 1;
      }
    }
  }

  return {
    lectures,
    skipped,
    meetingsWithEmptyRoomNumber
  };
}

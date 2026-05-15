import type { LectureMeeting, ScheduleFilter, TermName } from "./types";

function includeForTerm(lectureTerm: TermName, selectedTerm: TermName): boolean {
  if (selectedTerm === "Fall") {
    return lectureTerm === "Fall" || lectureTerm === "Year";
  }

  if (selectedTerm === "Winter") {
    return lectureTerm === "Winter" || lectureTerm === "Year";
  }

  if (selectedTerm === "Summer") {
    return lectureTerm === "Summer";
  }

  return lectureTerm === selectedTerm;
}

export function filterSchedule(lectures: LectureMeeting[], filters: ScheduleFilter): LectureMeeting[] {
  return lectures.filter((lecture) => {
    if (filters.academicSession && lecture.academicSession !== filters.academicSession) {
      return false;
    }

    if (filters.term && !includeForTerm(lecture.term, filters.term)) {
      return false;
    }

    if (
      filters.courseSessionCode &&
      filters.courseSessionCode !== "All" &&
      lecture.courseSessionCode !== filters.courseSessionCode
    ) {
      return false;
    }

    if (filters.buildingCode && lecture.buildingCode !== filters.buildingCode) {
      return false;
    }

    if (filters.roomNumber && lecture.roomNumber !== filters.roomNumber) {
      return false;
    }

    return true;
  });
}

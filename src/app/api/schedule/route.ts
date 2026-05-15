import { NextRequest, NextResponse } from "next/server";
import { filterSchedule } from "../../../lib/timetable/filterSchedule";
import { readTimetable } from "../../../lib/timetable/readTimetable";
import type { ScheduleFilter, TermName } from "../../../lib/timetable/types";

function parseTerm(value: string | null): TermName | undefined {
  if (value === "Fall" || value === "Winter" || value === "Summer" || value === "Year") {
    return value;
  }

  return undefined;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const timetable = await readTimetable();
  const filters: ScheduleFilter = {
    academicSession: searchParams.get("academicSession") || undefined,
    term: parseTerm(searchParams.get("term")),
    courseSessionCode: searchParams.get("courseSessionCode") || undefined,
    buildingCode: searchParams.get("buildingCode") || undefined,
    roomNumber: searchParams.get("roomNumber") || undefined
  };

  return NextResponse.json(filterSchedule(timetable.lectures, filters));
}

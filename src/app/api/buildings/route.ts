import { NextResponse } from "next/server";
import { getBuildingSummaries, readTimetable } from "../../../lib/timetable/readTimetable";

export async function GET() {
  const timetable = await readTimetable();
  return NextResponse.json(getBuildingSummaries(timetable.lectures));
}

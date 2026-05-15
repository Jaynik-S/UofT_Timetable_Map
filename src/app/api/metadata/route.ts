import { NextResponse } from "next/server";
import { buildMetadataResponse, readTimetable } from "../../../lib/timetable/readTimetable";

export async function GET() {
  const timetable = await readTimetable();
  return NextResponse.json(buildMetadataResponse(timetable));
}

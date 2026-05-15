import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  BuildingSummary,
  CurrentTimetableFile,
  LectureMeeting,
  TimetableMetadataResponse
} from "./types";

const CURRENT_TIMETABLE_PATH = path.join(process.cwd(), "data", "current-timetable.json");

export async function readTimetable(): Promise<CurrentTimetableFile> {
  const file = await readFile(CURRENT_TIMETABLE_PATH, "utf8");
  return JSON.parse(file) as CurrentTimetableFile;
}

export function getRoomLevelAvailable(lectures: LectureMeeting[]): boolean {
  return lectures.some((lecture) => lecture.roomNumber.trim().length > 0);
}

export function buildMetadataResponse(timetable: CurrentTimetableFile): TimetableMetadataResponse {
  return {
    ...timetable.metadata,
    roomLevelAvailable: getRoomLevelAvailable(timetable.lectures)
  };
}

export function getBuildingSummaries(lectures: LectureMeeting[]): BuildingSummary[] {
  const counts = new Map<string, number>();

  for (const lecture of lectures) {
    if (!lecture.buildingCode) {
      continue;
    }

    counts.set(lecture.buildingCode, (counts.get(lecture.buildingCode) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([buildingCode, lectureCount]) => ({ buildingCode, lectureCount }))
    .sort((a, b) => a.buildingCode.localeCompare(b.buildingCode));
}

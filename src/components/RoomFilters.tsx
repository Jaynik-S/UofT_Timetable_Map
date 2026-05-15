"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  BuildingSummary,
  LectureMeeting,
  TermName,
  TimetableMetadataResponse
} from "../lib/timetable/types";
import { WeeklyRoomCalendar } from "./WeeklyRoomCalendar";

type RoomFiltersProps = {
  metadata: TimetableMetadataResponse;
  buildings: BuildingSummary[];
  academicSessions: string[];
  courseSessionCodes: string[];
};

const TERM_OPTIONS: TermName[] = ["Fall", "Winter", "Summer"];

export function RoomFilters({
  metadata,
  buildings,
  academicSessions,
  courseSessionCodes
}: RoomFiltersProps) {
  const [academicSession, setAcademicSession] = useState(metadata.academicSession);
  const [term, setTerm] = useState<TermName>("Summer");
  const [courseSessionCode, setCourseSessionCode] = useState("All");
  const [buildingCode, setBuildingCode] = useState("");
  const [lectures, setLectures] = useState<LectureMeeting[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedBuildingCount = useMemo(
    () => buildings.find((building) => building.buildingCode === buildingCode)?.lectureCount ?? 0,
    [buildingCode, buildings]
  );

  useEffect(() => {
    if (!buildingCode) {
      setLectures([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({
      academicSession,
      term,
      courseSessionCode,
      buildingCode
    });

    setIsLoading(true);
    setError(null);

    fetch(`/api/schedule?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Schedule request failed with HTTP ${response.status}`);
        }

        return response.json() as Promise<LectureMeeting[]>;
      })
      .then((nextLectures) => {
        setLectures(nextLectures);
      })
      .catch((nextError: unknown) => {
        if (nextError instanceof DOMException && nextError.name === "AbortError") {
          return;
        }

        setError(nextError instanceof Error ? nextError.message : "Could not load schedule.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [academicSession, term, courseSessionCode, buildingCode]);

  return (
    <div className="space-y-5">
      <section className="border border-[var(--line)] bg-[var(--panel)] p-4">
        <div className="grid gap-4 md:grid-cols-5">
          <label className="space-y-1 text-sm">
            <span className="block font-medium">Academic session</span>
            <select
              className="w-full border border-[var(--line)] bg-[var(--panel)] px-3 py-2"
              value={academicSession}
              onChange={(event) => setAcademicSession(event.target.value)}
            >
              {academicSessions.map((session) => (
                <option key={session} value={session}>
                  {session}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="block font-medium">Term</span>
            <select
              className="w-full border border-[var(--line)] bg-[var(--panel)] px-3 py-2"
              value={term}
              onChange={(event) => setTerm(event.target.value as TermName)}
            >
              {TERM_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="block font-medium">Course session</span>
            <select
              className="w-full border border-[var(--line)] bg-[var(--panel)] px-3 py-2"
              value={courseSessionCode}
              onChange={(event) => setCourseSessionCode(event.target.value)}
            >
              <option value="All">All</option>
              {courseSessionCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="block font-medium">Building</span>
            <select
              className="w-full border border-[var(--line)] bg-[var(--panel)] px-3 py-2"
              value={buildingCode}
              onChange={(event) => setBuildingCode(event.target.value)}
            >
              <option value="">Select building</option>
              {buildings.map((building) => (
                <option key={building.buildingCode} value={building.buildingCode}>
                  {building.buildingCode} ({building.lectureCount})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm">
            <span className="block font-medium">Room</span>
            {/* TODO: Enable room filtering when TTB exposes roomNumber in the accessible dataset. */}
            <select className="w-full border border-[var(--line)] bg-[oklch(0.94_0.006_95)] px-3 py-2 text-[var(--muted)]" disabled>
              <option>Unavailable</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-col gap-2 text-sm text-[var(--muted)] md:flex-row md:items-center md:justify-between">
          <p>
            Room-level filtering is not currently available because UofT Timetable Builder does not expose room numbers in this dataset.
          </p>
          <p>
            {buildingCode ? `${selectedBuildingCount} building-level meetings before filters` : `${buildings.length} buildings available`}
          </p>
        </div>
      </section>

      <WeeklyRoomCalendar
        lectures={lectures}
        selectedBuilding={buildingCode}
        isLoading={isLoading}
        error={error}
      />
    </div>
  );
}

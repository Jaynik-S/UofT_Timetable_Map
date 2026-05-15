import { RoomFilters } from "../components/RoomFilters";
import {
  buildMetadataResponse,
  getBuildingSummaries,
  readTimetable
} from "../lib/timetable/readTimetable";

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function formatUpdatedAt(scrapedAt: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Toronto"
  }).format(new Date(scrapedAt));
}

export default async function Home() {
  const timetable = await readTimetable();
  const metadata = buildMetadataResponse(timetable);
  const buildings = getBuildingSummaries(timetable.lectures);
  const academicSessions = uniqueSorted([
    metadata.academicSession,
    ...timetable.lectures.map((lecture) => lecture.academicSession)
  ]);
  const courseSessionCodes = uniqueSorted(timetable.lectures.map((lecture) => lecture.courseSessionCode));

  return (
    <main className="min-h-screen px-5 py-6 md:px-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        <header className="space-y-3">
          <div className="flex flex-col gap-3 border-b border-[var(--line)] pb-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                Building timetable
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-normal md:text-4xl">
                UofT lecture usage by building
              </h1>
            </div>
            <div className="text-sm text-[var(--muted)] md:text-right">
              <p>Unofficial UofT timetable viewer.</p>
              <p>Data last updated: {formatUpdatedAt(metadata.scrapedAt)}.</p>
            </div>
          </div>

          <div className="grid gap-3 text-sm md:grid-cols-4">
            <div className="border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="text-[var(--muted)]">Session</div>
              <div className="font-semibold">{metadata.academicSession}</div>
            </div>
            <div className="border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="text-[var(--muted)]">Lectures</div>
              <div className="font-semibold">{metadata.lectureMeetingCount}</div>
            </div>
            <div className="border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="text-[var(--muted)]">Buildings</div>
              <div className="font-semibold">{metadata.uniqueBuildings}</div>
            </div>
            <div className="border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="text-[var(--muted)]">Room data</div>
              <div className="font-semibold">{metadata.roomLevelAvailable ? "Available" : "Unavailable"}</div>
            </div>
          </div>
        </header>

        <RoomFilters
          metadata={metadata}
          buildings={buildings}
          academicSessions={academicSessions}
          courseSessionCodes={courseSessionCodes}
        />
      </div>
    </main>
  );
}

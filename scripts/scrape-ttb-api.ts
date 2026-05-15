import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { normalizeTtbCourse } from "../src/lib/timetable/normalizeTtbCourse";
import type {
  CurrentTimetableFile,
  LectureMeeting,
  RawTtbCourse,
  SkippedRecord
} from "../src/lib/timetable/types";

const SOURCE_URL = "https://ttb.utoronto.ca/";
const API_URL = "https://api.easi.utoronto.ca/ttb/getPageableCourses";
const DEFAULT_FACULTY_DIVISION = "Faculty of Arts and Science";
const DEFAULT_ACADEMIC_SESSION = "Summer 2026";
const DEFAULT_DIVISION_CODE = "ARTSC";
const DEFAULT_MAX_PAGES = 100;
const MIN_DELAY_MS = 200;
const MAX_DELAY_MS = 500;
const MAX_RETRIES = 3;

type JsonObject = Record<string, unknown>;

type RawNetworkCandidate = {
  url?: string;
  method?: string;
  requestPostData?: string;
  requestPostDataJson?: unknown;
  json?: unknown;
};

type RawNetworkFile = {
  capturedAt?: string;
  source?: string;
  facultyDivision?: string;
  academicSession?: string;
  candidateResponses?: RawNetworkCandidate[];
};

type PageResult = {
  page: number;
  status: number;
  total: number | null;
  pageSize: number | null;
  courses: RawTtbCourse[];
  responseJson: unknown;
};

type RunConfig = {
  timestamp: string;
  scrapesDir: string;
  rawPaginatedPath: string;
  normalizedPath: string;
  currentTimetablePath: string;
  facultyDivision: string;
  academicSession: string;
  maxPages: number;
};

function isRecord(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parsePositiveInteger(value: string | undefined, defaultValue: number): number {
  if (!value) {
    return defaultValue;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

function buildConfig(): RunConfig {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const scrapesDir = path.join(process.cwd(), "data", "scrapes");

  return {
    timestamp,
    scrapesDir,
    rawPaginatedPath: path.join(scrapesDir, `raw-paginated-ttb-${timestamp}.json`),
    normalizedPath: path.join(scrapesDir, `normalized-ttb-${timestamp}.json`),
    currentTimetablePath: path.join(process.cwd(), "data", "current-timetable.json"),
    facultyDivision: process.env.TTB_FACULTY_DIVISION ?? DEFAULT_FACULTY_DIVISION,
    academicSession: process.env.TTB_ACADEMIC_SESSION ?? DEFAULT_ACADEMIC_SESSION,
    maxPages: parsePositiveInteger(process.env.TTB_MAX_PAGES, DEFAULT_MAX_PAGES)
  };
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function cloneJsonObject<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getPageableCoursePayload(responseJson: unknown): JsonObject | null {
  if (!isRecord(responseJson)) {
    return null;
  }

  const payload = responseJson.payload;
  if (!isRecord(payload)) {
    return null;
  }

  const pageableCourse = payload.pageableCourse;
  return isRecord(pageableCourse) ? pageableCourse : null;
}

function getCoursesFromResponse(responseJson: unknown): RawTtbCourse[] {
  const pageableCourse = getPageableCoursePayload(responseJson);
  const courses = pageableCourse?.courses;
  return Array.isArray(courses) ? (courses as RawTtbCourse[]) : [];
}

function getNumberField(source: JsonObject | null, key: string): number | null {
  const value = source?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getStringArrayField(source: JsonObject, key: string): string[] {
  const value = source[key];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

async function readJsonFile(filePath: string): Promise<unknown> {
  return JSON.parse(await readFile(filePath, "utf8")) as unknown;
}

async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function findLatestRawNetworkFile(config: RunConfig): Promise<{ filePath: string; file: RawNetworkFile }> {
  const entries = await readdir(config.scrapesDir);
  const candidates = await Promise.all(
    entries
      .filter((entry) => /^raw-network-.*\.json$/.test(entry))
      .map(async (entry) => {
        const filePath = path.join(config.scrapesDir, entry);
        const fileStat = await stat(filePath);
        const parsed = await readJsonFile(filePath);
        return {
          filePath,
          mtimeMs: fileStat.mtimeMs,
          file: parsed as RawNetworkFile
        };
      })
  );

  const matchingSession = candidates
    .filter((candidate) => candidate.file.academicSession === config.academicSession)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const fallback = candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const selected = matchingSession[0] ?? fallback[0];

  if (!selected) {
    throw new Error(`No raw-network JSON files found in ${config.scrapesDir}`);
  }

  return {
    filePath: selected.filePath,
    file: selected.file
  };
}

function findCapturedCourseRequest(rawFile: RawNetworkFile): RawNetworkCandidate {
  const candidate = rawFile.candidateResponses?.find((response) => response.url?.includes("getPageableCourses"));

  if (!candidate) {
    throw new Error("No getPageableCourses candidate response found in the latest raw-network JSON file.");
  }

  return candidate;
}

function extractRequestPayload(candidate: RawNetworkCandidate): JsonObject {
  if (isRecord(candidate.requestPostDataJson)) {
    return cloneJsonObject(candidate.requestPostDataJson);
  }

  if (candidate.requestPostData) {
    const parsed = JSON.parse(candidate.requestPostData) as unknown;
    if (isRecord(parsed)) {
      return parsed;
    }
  }

  throw new Error(
    "The selected raw-network file does not include requestPostDataJson for getPageableCourses. Rerun npm run scrape:ttb with TTB_ACADEMIC_SESSION='Summer 2026' after the discovery script update."
  );
}

function buildPayloadForPage(basePayload: JsonObject, page: number): JsonObject {
  const payload = cloneJsonObject(basePayload);
  payload.page = page;
  return payload;
}

async function delayBetweenRequests(): Promise<void> {
  const delayMs = MIN_DELAY_MS + Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS + 1));
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

async function fetchPage(basePayload: JsonObject, page: number): Promise<PageResult> {
  const payload = buildPayloadForPage(basePayload, page);
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      console.log(`[ttb-api] Fetching page ${page}, attempt ${attempt}`);
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "accept": "application/json, text/plain, */*",
          "content-type": "application/json",
          "origin": SOURCE_URL.replace(/\/$/, ""),
          "referer": SOURCE_URL
        },
        body: JSON.stringify(payload)
      });

      const text = await response.text();
      const responseJson = JSON.parse(text) as unknown;

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${text.slice(0, 500)}`);
      }

      const pageableCourse = getPageableCoursePayload(responseJson);
      const courses = getCoursesFromResponse(responseJson);

      return {
        page,
        status: response.status,
        total: getNumberField(pageableCourse, "total"),
        pageSize: getNumberField(pageableCourse, "pageSize"),
        courses,
        responseJson
      };
    } catch (error) {
      lastError = error;
      console.warn(`[ttb-api] Page ${page} attempt ${attempt} failed: ${toErrorMessage(error)}`);

      if (attempt < MAX_RETRIES) {
        await delayBetweenRequests();
      }
    }
  }

  throw new Error(`Page ${page} failed after ${MAX_RETRIES} attempts: ${toErrorMessage(lastError)}`);
}

function summarizeOutput(lectures: LectureMeeting[]): {
  uniqueBuildings: number;
  uniqueRooms: number;
  meetingsWithEmptyRoomNumber: number;
} {
  const buildings = new Set<string>();
  const rooms = new Set<string>();
  let meetingsWithEmptyRoomNumber = 0;

  for (const lecture of lectures) {
    if (lecture.buildingCode) {
      buildings.add(lecture.buildingCode);
    }

    if (lecture.roomNumber) {
      rooms.add(`${lecture.buildingCode}${lecture.roomNumber}`);
    } else {
      meetingsWithEmptyRoomNumber += 1;
    }
  }

  return {
    uniqueBuildings: buildings.size,
    uniqueRooms: rooms.size,
    meetingsWithEmptyRoomNumber
  };
}

function normalizeCourses(
  courses: RawTtbCourse[],
  facultyDivision: string,
  academicSession: string
): { lectures: LectureMeeting[]; skipped: SkippedRecord[]; meetingsWithEmptyRoomNumber: number } {
  const lectures: LectureMeeting[] = [];
  const skipped: SkippedRecord[] = [];
  let meetingsWithEmptyRoomNumber = 0;

  for (const course of courses) {
    const result = normalizeTtbCourse(course, {
      facultyDivision,
      academicSession
    });

    lectures.push(...result.lectures);
    skipped.push(...result.skipped);
    meetingsWithEmptyRoomNumber += result.meetingsWithEmptyRoomNumber;
  }

  return {
    lectures,
    skipped,
    meetingsWithEmptyRoomNumber
  };
}

async function main(): Promise<void> {
  const config = buildConfig();
  await mkdir(config.scrapesDir, { recursive: true });
  await mkdir(path.dirname(config.currentTimetablePath), { recursive: true });

  const { filePath: requestSourcePath, file: rawNetworkFile } = await findLatestRawNetworkFile(config);
  const capturedRequest = findCapturedCourseRequest(rawNetworkFile);
  const basePayload = extractRequestPayload(capturedRequest);
  const divisionCode = getStringArrayField(basePayload, "divisions")[0] ?? DEFAULT_DIVISION_CODE;
  const allCourses: RawTtbCourse[] = [];
  const pages: PageResult[] = [];
  let apiTotal: number | null = null;
  let stoppedReason = "";
  let maxPagesReached = false;

  console.log(`[ttb-api] Using raw request source: ${requestSourcePath}`);
  console.log(`[ttb-api] Academic session: ${config.academicSession}`);
  console.log(`[ttb-api] Division code: ${divisionCode}`);
  console.log(`[ttb-api] Max pages: ${config.maxPages}`);

  for (let page = 1; page <= config.maxPages; page += 1) {
    try {
      const pageResult = await fetchPage(basePayload, page);
      const courseCount = pageResult.courses.length;
      pages.push(pageResult);
      allCourses.push(...pageResult.courses);

      if (pageResult.total !== null) {
        apiTotal = pageResult.total;
      }

      console.log(
        `[ttb-api] Page ${page}: ${courseCount} courses, collected ${allCourses.length}${apiTotal === null ? "" : `/${apiTotal}`}`
      );

      if (courseCount === 0) {
        stoppedReason = "courses array is empty";
        break;
      }

      if (apiTotal !== null && allCourses.length >= apiTotal) {
        stoppedReason = "collected courses reached API total";
        break;
      }

      if (page === config.maxPages) {
        maxPagesReached = true;
        stoppedReason = "maxPages safety limit reached";
        break;
      }

      await delayBetweenRequests();
    } catch (error) {
      stoppedReason = toErrorMessage(error);
      console.warn(`[ttb-api] Stopping pagination safely: ${stoppedReason}`);
      break;
    }
  }

  const normalized = normalizeCourses(allCourses, config.facultyDivision, config.academicSession);
  const outputSummary = summarizeOutput(normalized.lectures);
  const metadata = {
    source: SOURCE_URL,
    apiUrl: API_URL,
    facultyDivision: config.facultyDivision,
    divisionCode,
    academicSession: config.academicSession,
    scrapedAt: new Date().toISOString(),
    courseCount: apiTotal ?? allCourses.length,
    lectureMeetingCount: normalized.lectures.length,
    skippedCount: normalized.skipped.length,
    uniqueBuildings: outputSummary.uniqueBuildings,
    uniqueRooms: outputSummary.uniqueRooms,
    meetingsWithEmptyRoomNumber: normalized.meetingsWithEmptyRoomNumber,
    pagesFetched: pages.length,
    maxPagesReached
  };
  const normalizedOutput: CurrentTimetableFile = {
    metadata,
    lectures: normalized.lectures,
    skipped: normalized.skipped
  };

  await writeJsonFile(config.rawPaginatedPath, {
    metadata: {
      source: SOURCE_URL,
      apiUrl: API_URL,
      requestSourcePath,
      facultyDivision: config.facultyDivision,
      divisionCode,
      academicSession: config.academicSession,
      scrapedAt: metadata.scrapedAt,
      apiTotal,
      coursesCollected: allCourses.length,
      pagesFetched: pages.length,
      stoppedReason,
      maxPagesReached
    },
    requestPayload: basePayload,
    pages: pages.map((page) => ({
      page: page.page,
      status: page.status,
      total: page.total,
      pageSize: page.pageSize,
      courseCount: page.courses.length,
      responseJson: page.responseJson
    }))
  });
  await writeJsonFile(config.normalizedPath, normalizedOutput);
  await writeJsonFile(config.currentTimetablePath, normalizedOutput);

  console.log("[ttb-api] Summary");
  console.log(`[ttb-api] pages fetched: ${pages.length}`);
  console.log(`[ttb-api] API total: ${apiTotal ?? "unknown"}`);
  console.log(`[ttb-api] total courses collected: ${allCourses.length}`);
  console.log(`[ttb-api] total lecture meetings saved: ${normalized.lectures.length}`);
  console.log(`[ttb-api] total skipped: ${normalized.skipped.length}`);
  console.log(`[ttb-api] unique buildings: ${outputSummary.uniqueBuildings}`);
  console.log(`[ttb-api] unique rooms: ${outputSummary.uniqueRooms}`);
  console.log(`[ttb-api] meetings with empty roomNumber: ${normalized.meetingsWithEmptyRoomNumber}`);
  console.log(`[ttb-api] raw output path: ${config.rawPaginatedPath}`);
  console.log(`[ttb-api] normalized output path: ${config.normalizedPath}`);
  console.log(`[ttb-api] current-timetable path: ${config.currentTimetablePath}`);
  console.log(`[ttb-api] stopped reason: ${stoppedReason || "completed"}`);
}

main().catch((error: unknown) => {
  process.exitCode = 1;
  console.error(`[ttb-api] Scrape failed: ${toErrorMessage(error)}`);
});

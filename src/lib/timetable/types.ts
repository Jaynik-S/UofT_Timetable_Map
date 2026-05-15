export type DayName = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday";

export type TermName = "Fall" | "Winter" | "Summer" | "Year";

export type LectureMeeting = {
  courseCode: string;
  courseSessionCode: string;
  fullCourseCode: string;
  courseTitle: string;
  lectureSection: string;
  professorName: string;
  day: DayName;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  location: string;
  buildingCode: string;
  roomNumber: string;
  buildingName: string | null;
  sessionCode: string;
  term: TermName;
  facultyDivision: string;
  academicSession: string;
  warnings: string[];
};

export type SkipReason =
  | "non-lecture section"
  | "cancelled section"
  | "TBA section"
  | "no meeting times"
  | "missing building"
  | "missing building code"
  | "invalid day"
  | "missing start/end time"
  | "end before start"
  | "non-in-person section";

export type SkippedRecord = {
  reason: SkipReason;
  courseCode: string;
  fullCourseCode: string;
  courseTitle: string;
  lectureSection: string;
  sessionCode: string | null;
  details?: string;
};

export type TimetableMetadata = {
  source: string;
  apiUrl: string;
  facultyDivision: string;
  divisionCode: string;
  academicSession: string;
  scrapedAt: string;
  courseCount: number;
  lectureMeetingCount: number;
  skippedCount: number;
  uniqueBuildings: number;
  uniqueRooms: number;
  meetingsWithEmptyRoomNumber: number;
  pagesFetched?: number;
  maxPagesReached?: boolean;
};

export type TimetableMetadataResponse = TimetableMetadata & {
  roomLevelAvailable: boolean;
};

export type BuildingSummary = {
  buildingCode: string;
  lectureCount: number;
};

export type ScheduleFilter = {
  academicSession?: string;
  term?: TermName;
  courseSessionCode?: string;
  buildingCode?: string;
  roomNumber?: string;
};

export type LaidOutLecture = {
  lecture: LectureMeeting;
  overlapColumn: number;
  overlapColumnCount: number;
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
  startsBeforeVisibleRange: boolean;
  endsAfterVisibleRange: boolean;
};

export type CurrentTimetableFile = {
  metadata: TimetableMetadata;
  lectures: LectureMeeting[];
  skipped: SkippedRecord[];
};

export type RawTtbInstructor = {
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  displayName?: string | null;
  [key: string]: unknown;
};

export type RawTtbBuilding = {
  buildingCode?: string | null;
  buildingRoomNumber?: string | null;
  buildingRoomSuffix?: string | null;
  buildingName?: string | null;
  [key: string]: unknown;
};

export type RawTtbMeetingTime = {
  start?: {
    day?: number | null;
    millisofday?: number | null;
    [key: string]: unknown;
  } | null;
  end?: {
    day?: number | null;
    millisofday?: number | null;
    [key: string]: unknown;
  } | null;
  building?: RawTtbBuilding | null;
  sessionCode?: string | null;
  [key: string]: unknown;
};

export type RawTtbDeliveryMode = {
  session?: string | null;
  mode?: string | null;
  [key: string]: unknown;
};

export type RawTtbSection = {
  name?: string | null;
  type?: string | null;
  teachMethod?: string | null;
  cancelInd?: string | null;
  tbaInd?: string | null;
  meetingTimes?: RawTtbMeetingTime[] | null;
  instructors?: RawTtbInstructor[] | null;
  deliveryModes?: RawTtbDeliveryMode[] | null;
  [key: string]: unknown;
};

export type RawTtbCourse = {
  code?: string | null;
  sectionCode?: string | null;
  title?: string | null;
  name?: string | null;
  faculty?: string | null;
  sections?: RawTtbSection[] | null;
  [key: string]: unknown;
};

export type NormalizeContext = {
  facultyDivision: string;
  academicSession: string;
};

export type NormalizeResult = {
  lectures: LectureMeeting[];
  skipped: SkippedRecord[];
  meetingsWithEmptyRoomNumber: number;
};

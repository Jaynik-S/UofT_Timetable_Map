import { describe, expect, test } from "vitest";
import { formatMinutes, millisOfDayToTime } from "../src/lib/timetable/time";
import { buildLocation, inferTermFromSessionCode } from "../src/lib/timetable/location";
import { normalizeTtbCourse } from "../src/lib/timetable/normalizeTtbCourse";
import type { RawTtbCourse } from "../src/lib/timetable/types";

const baseCourse: RawTtbCourse = {
  code: "ACT240H1",
  sectionCode: "F",
  title: "Mathematics of Investment & Credit",
  name: "Mathematics of Investment & Credit",
  faculty: "Faculty of Arts and Science",
  sections: []
};

describe("timetable time helpers", () => {
  test("converts millisofday to HH:mm and minutes", () => {
    expect(millisOfDayToTime(54_000_000)).toEqual({
      time: "15:00",
      minutes: 900
    });
  });

  test("formats minutes as zero-padded 24-hour time", () => {
    expect(formatMinutes(9 * 60 + 5)).toBe("09:05");
  });
});

describe("location helpers", () => {
  test("builds location from building code, room number, and suffix", () => {
    expect(
      buildLocation({
        buildingCode: "MP",
        buildingRoomNumber: "203",
        buildingRoomSuffix: "A",
        buildingName: "McLennan Physical Laboratories"
      })
    ).toEqual({
      location: "MP203A",
      buildingCode: "MP",
      roomNumber: "203A",
      buildingName: "McLennan Physical Laboratories",
      hasEmptyRoomNumber: false
    });
  });

  test("keeps building-only records and marks empty room numbers", () => {
    expect(
      buildLocation({
        buildingCode: "MP",
        buildingRoomNumber: "",
        buildingRoomSuffix: "",
        buildingName: null
      })
    ).toEqual({
      location: "MP",
      buildingCode: "MP",
      roomNumber: "",
      buildingName: null,
      hasEmptyRoomNumber: true
    });
  });

  test("infers summer sub-terms from session code suffixes", () => {
    expect(inferTermFromSessionCode("20265F")).toBe("Fall");
    expect(inferTermFromSessionCode("20265S")).toBe("Winter");
    expect(inferTermFromSessionCode("20265")).toBe("Summer");
  });
});

describe("normalizeTtbCourse", () => {
  test("normalizes in-person lecture meeting records", () => {
    const result = normalizeTtbCourse(baseCourse, {
      facultyDivision: "Faculty of Arts and Science",
      academicSession: "Summer 2026"
    }, {
      name: "LEC0101",
      type: "Lecture",
      teachMethod: "LEC",
      cancelInd: "N",
      tbaInd: "N",
      instructors: [
        { firstName: "Hassan", lastName: "Abdelrahman" },
        { firstName: "Ada", lastName: "Lovelace" }
      ],
      meetingTimes: [
        {
          start: { day: 1, millisofday: 54_000_000 },
          end: { day: 1, millisofday: 61_200_000 },
          sessionCode: "20265F",
          building: {
            buildingCode: "MP",
            buildingRoomNumber: "203",
            buildingRoomSuffix: "",
            buildingName: null
          }
        }
      ],
      deliveryModes: [{ session: "20265F", mode: "INPER" }]
    });

    expect(result.lectures).toEqual([
      {
        courseCode: "ACT240",
        courseSessionCode: "F",
        fullCourseCode: "ACT240H1",
        courseTitle: "Mathematics of Investment & Credit",
        lectureSection: "LEC0101",
        professorName: "Hassan Abdelrahman; Ada Lovelace",
        day: "Monday",
        startTime: "15:00",
        endTime: "17:00",
        startMinutes: 900,
        endMinutes: 1020,
        location: "MP203",
        buildingCode: "MP",
        roomNumber: "203",
        buildingName: null,
        sessionCode: "20265F",
        term: "Fall",
        facultyDivision: "Faculty of Arts and Science",
        academicSession: "Summer 2026",
        warnings: []
      }
    ]);
    expect(result.skipped).toEqual([]);
  });

  test("keeps lecture records with empty room numbers and records a warning", () => {
    const result = normalizeTtbCourse(baseCourse, {
      facultyDivision: "Faculty of Arts and Science",
      academicSession: "Summer 2026"
    }, {
      name: "LEC0101",
      type: "Lecture",
      teachMethod: "LEC",
      cancelInd: "N",
      tbaInd: "N",
      instructors: [],
      meetingTimes: [
        {
          start: { day: 3, millisofday: 32_400_000 },
          end: { day: 3, millisofday: 43_200_000 },
          sessionCode: "20265",
          building: {
            buildingCode: "MP",
            buildingRoomNumber: "",
            buildingRoomSuffix: "",
            buildingName: null
          }
        }
      ],
      deliveryModes: [{ session: "20265", mode: "INPER" }]
    });

    expect(result.lectures).toHaveLength(1);
    expect(result.lectures[0]?.roomNumber).toBe("");
    expect(result.lectures[0]?.warnings).toEqual(["empty roomNumber"]);
    expect(result.skipped).toEqual([]);
  });

  test("skips non-lecture, cancelled, TBA, invalid-day, and online sections with reasons", () => {
    const sectionCases = [
      { name: "TUT0101", type: "Tutorial", teachMethod: "TUT" },
      { name: "LEC0201", type: "Lecture", teachMethod: "LEC", cancelInd: "Y" },
      { name: "LEC0301", type: "Lecture", teachMethod: "LEC", tbaInd: "Y" },
      {
        name: "LEC0401",
        type: "Lecture",
        teachMethod: "LEC",
        meetingTimes: [{ start: { day: 6, millisofday: 1 }, end: { day: 6, millisofday: 2 }, building: { buildingCode: "MP" } }]
      },
      {
        name: "LEC0501",
        type: "Lecture",
        teachMethod: "LEC",
        deliveryModes: [{ session: "20265", mode: "ONLASYNC" }],
        meetingTimes: [{ start: { day: 1, millisofday: 1 }, end: { day: 1, millisofday: 2 }, building: { buildingCode: "MP" } }]
      }
    ];

    const results = sectionCases.map((section) =>
      normalizeTtbCourse(baseCourse, {
        facultyDivision: "Faculty of Arts and Science",
        academicSession: "Summer 2026"
      }, section)
    );

    expect(results.flatMap((result) => result.lectures)).toEqual([]);
    expect(results.flatMap((result) => result.skipped).map((record) => record.reason)).toEqual([
      "non-lecture section",
      "cancelled section",
      "TBA section",
      "invalid day",
      "non-in-person section"
    ]);
  });
});

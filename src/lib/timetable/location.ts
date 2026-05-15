import type { RawTtbBuilding, TermName } from "./types";

export type BuiltLocation = {
  location: string;
  buildingCode: string;
  roomNumber: string;
  buildingName: string | null;
  hasEmptyRoomNumber: boolean;
};

export function buildLocation(building: RawTtbBuilding): BuiltLocation {
  const buildingCode = (building.buildingCode ?? "").trim();
  const roomBase = (building.buildingRoomNumber ?? "").trim();
  const roomSuffix = (building.buildingRoomSuffix ?? "").trim();
  const roomNumber = `${roomBase}${roomSuffix}`;

  return {
    location: `${buildingCode}${roomNumber}`,
    buildingCode,
    roomNumber,
    buildingName: building.buildingName ?? null,
    hasEmptyRoomNumber: roomBase.length === 0
  };
}

export function inferTermFromSessionCode(sessionCode: string | null | undefined): TermName {
  if (!sessionCode) {
    return "Summer";
  }

  const suffix = sessionCode.trim().slice(-1).toUpperCase();

  if (suffix === "F") {
    return "Fall";
  }

  if (suffix === "S") {
    return "Winter";
  }

  if (suffix === "Y") {
    return "Year";
  }

  return "Summer";
}

export function extractCatalogCourseCode(fullCourseCode: string): string {
  const match = fullCourseCode.match(/^([A-Z]{3,4}\d{3})/);
  return match?.[1] ?? fullCourseCode;
}

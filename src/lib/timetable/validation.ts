import type { RawTtbSection } from "./types";

const NON_IN_PERSON_MODE_PATTERN = /(ONL|ONLINE|ASYNC|ASYNCHRONOUS)/i;
const IN_PERSON_MODE_PATTERN = /(INPER|IN_PERSON|IN-PERSON|PERSON)/i;

export function isLectureSection(section: RawTtbSection): boolean {
  if ((section.teachMethod ?? "").trim().toUpperCase() !== "LEC") {
    return false;
  }

  if (section.type && section.type.trim().toLowerCase() !== "lecture") {
    return false;
  }

  return true;
}

export function isCancelledSection(section: RawTtbSection): boolean {
  return (section.cancelInd ?? "").trim().toUpperCase() === "Y";
}

export function isTbaSection(section: RawTtbSection): boolean {
  return (section.tbaInd ?? "").trim().toUpperCase() === "Y";
}

export function isInPersonSection(section: RawTtbSection): boolean {
  const modes = section.deliveryModes?.map((deliveryMode) => deliveryMode.mode ?? "").filter(Boolean) ?? [];

  if (modes.length === 0) {
    return true;
  }

  if (modes.some((mode) => IN_PERSON_MODE_PATTERN.test(mode))) {
    return true;
  }

  return !modes.some((mode) => NON_IN_PERSON_MODE_PATTERN.test(mode));
}

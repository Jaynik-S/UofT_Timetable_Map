export type CourseColor = {
  background: string;
  border: string;
  text: string;
};

function hashCourseCode(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}

export function getCourseColor(courseCode: string): CourseColor {
  const hash = hashCourseCode(courseCode);
  const hue = hash % 360;

  return {
    background: `hsl(${hue} 68% 92%)`,
    border: `hsl(${hue} 48% 52%)`,
    text: `hsl(${hue} 46% 20%)`
  };
}

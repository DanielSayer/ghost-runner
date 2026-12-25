function courseName(distance: number, unit: "km" | "mi") {
  return `${distance.toFixed(2)} ${unit} course`;
}

export function generatedCourseName(metres: number) {
  return courseName(metres / 1000, "km");
}

export function displayCourseName(name: string, named: boolean, scale: number) {
  if (named || scale === 1000) return name;
  const match = /^([0-9.]+) km course$/.exec(name);
  return match ? courseName((Number(match[1]) * 1000) / scale, "mi") : name;
}

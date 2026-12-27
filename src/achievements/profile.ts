export type Profile = { pins: string[]; birthday?: string };

export function validBirthday(month: number, day: number) {
  return (
    month > 0 &&
    month <= 12 &&
    day > 0 &&
    day <= new Date(2000, month, 0).getDate()
  );
}

export function readProfile(raw: string | null): Profile {
  if (raw === null) return { pins: [] };
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || !("pins" in value))
    throw Error("Invalid cabinet");
  const { pins } = value;
  if (
    !Array.isArray(pins) ||
    pins.length > 3 ||
    !pins.every((t) => typeof t === "string")
  )
    throw Error("Invalid pins");
  if (!("birthday" in value)) return { pins };
  const { birthday } = value;
  if (typeof birthday !== "string" || !/^\d{1,2}-\d{1,2}$/.test(birthday))
    throw Error("Invalid birthday");
  const [month, day] = birthday.split("-").map(Number);
  if (!validBirthday(month, day)) throw Error("Invalid birthday");
  return { pins, birthday: month + "-" + day };
}

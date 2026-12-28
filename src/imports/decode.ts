import { Decoder, Stream } from "@garmin/fitsdk";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import {
  heartRate,
  indoorRun,
  type SensorSample,
  type Fix,
  track,
  validZoneTimes,
  validBoundaries,
  RecordingError,
} from "../engine/recording";

export function gpx(name: string, xml: string) {
  if (/<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw new RecordingError("Invalid GPX file.");
  const data = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    isArray: (tag) => ["trk", "trkseg", "trkpt"].includes(tag),
  }).parse(xml);
  const tracks = data.gpx?.trk;
  if (tracks?.length !== 1 || tracks[0].trkseg?.length !== 1)
    throw new RecordingError("Choose a GPX with one continuous track.");
  const points: {
    "@_lat": string;
    "@_lon": string;
    time: string;
    extensions?: unknown;
  }[] = tracks[0].trkseg[0].trkpt ?? [];
  return track(
    name,
    points.map((p) => {
      const fix = {
        lat: Number(p["@_lat"] || NaN),
        lon: Number(p["@_lon"] || NaN),
        t: Date.parse(p.time) / 1000,
      };
      const hr = heartRate(gpxHr(p.extensions));
      return hr == null ? fix : { ...fix, hr };
    }),
  );
}
// Garmin TrackPointExtension (any namespace prefix) or a bare hr/heartrate tag.
function gpxHr(extensions: unknown): unknown {
  if (!extensions || typeof extensions !== "object") return;
  const ext = extensions as Record<string, unknown>;
  for (const key of ["hr", "heartrate", "HeartRate"]) {
    const value = ext[key];
    if (value != null && typeof value !== "object") return value;
  }
  for (const value of Object.values(ext)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      const hr = gpxHr(item);
      if (hr != null) return hr;
    }
  }
}
export function fit(name: string, bytes: Uint8Array, indoorHint = false) {
  const decoder = new Decoder(Stream.fromByteArray(bytes));
  if (!decoder.checkIntegrity())
    throw new RecordingError("Invalid or incomplete FIT file.");
  const { messages, errors } = decoder.read({ convertDateTimesToDates: true });
  if (errors.length)
    throw new RecordingError("Could not decode this FIT activity.");
  const sessions = messages.sessionMesgs ?? [];
  const s = sessions.length === 1 ? sessions[0] : undefined;
  // Lap messages also carry zone totals. Only use the whole session.
  const zones = messages.timeInZoneMesgs?.find(
    (z) =>
      z.referenceMesg === "session" &&
      (z.referenceIndex == null || z.referenceIndex === (s?.messageIndex ?? 0)),
  );
  const seconds = validZoneTimes(zones?.timeInHrZone)
    ? zones.timeInHrZone
    : s?.timeInHrZone;
  const bounds = zones?.hrZoneHighBoundary;
  const hrZones = validZoneTimes(seconds)
    ? {
        seconds,
        ...(validBoundaries(bounds, seconds.length)
          ? { boundaries: bounds }
          : {}),
      }
    : undefined;
  const positive = (v?: number) =>
    v != null && Number.isFinite(v) && v > 0 ? v : undefined;
  // FIT running cadence counts strides (two steps), unlike cycling rpm.
  function stepsPerMinute(strides?: number, fraction = 0) {
    if (strides && strides > 0 && strides < 160)
      return Math.round(2 * (strides + fraction));
  }
  const session = s
    ? {
        ...(typeof s.sport === "string" ? { sport: s.sport } : {}),
        start:
          s.startTime instanceof Date
            ? s.startTime.getTime() / 1000
            : undefined,
        elapsed: positive(s.totalElapsedTime),
        timer: positive(s.totalTimerTime),
        distance: positive(s.totalDistance),
        calories: positive(s.totalCalories),
        minHr: heartRate(s.minHeartRate),
        avgSpm: stepsPerMinute(s.avgRunningCadence, s.avgFractionalCadence),
        maxSpm: stepsPerMinute(s.maxRunningCadence, s.maxFractionalCadence),
        steps: s.totalStrides ? s.totalStrides * 2 : undefined,
        avgPower: positive(s.avgPower),
        maxPower: positive(s.maxPower),
        ascent: s.totalAscent,
        descent: s.totalDescent,
        temperature: s.avgTemperature,
        maxSpeed: positive(s.enhancedMaxSpeed ?? s.maxSpeed),
        stepLength: positive(s.avgStepLength),
        groundContact: positive(s.avgStanceTime),
        oscillation: positive(s.avgVerticalOscillation),
        verticalRatio: positive(s.avgVerticalRatio),
        aerobicEffect: s.totalTrainingEffect,
        anaerobicEffect: s.totalAnaerobicTrainingEffect,
        avgHr: s.avgHeartRate,
        maxHr: s.maxHeartRate,
        ...(hrZones ? { hrZones } : {}),
      }
    : undefined;
  // Missing positions alone say nothing about the sport. Only trust the watch
  // sub-sport or the activity selected from an indoor provider listing.
  const sportMessage =
    messages.sportMesgs?.length === 1 ? messages.sportMesgs[0] : undefined;
  const sport = s?.sport ?? sportMessage?.sport;
  const subSport =
    s?.subSport && s.subSport !== "generic"
      ? s.subSport
      : sportMessage?.subSport;
  const running =
    !sport ||
    sport === "generic" ||
    sport === "running" ||
    sport === "fitnessEquipment";
  const indoor =
    sessions.length <= 1 &&
    running &&
    (indoorHint ||
      subSport === "treadmill" ||
      subSport === "indoorRunning" ||
      (sport === "running" && subSport === "virtualActivity"));
  const deg = 180 / 2 ** 31;
  const fixes: Fix[] = [],
    records: SensorSample[] = [];
  let lastDistance: number | undefined;
  for (const r of messages.recordMesgs ?? []) {
    if (indoor) lastDistance = positive(r.distance) ?? lastDistance;
    if (!(r.timestamp instanceof Date)) continue;
    const sample: SensorSample = {
      t: r.timestamp.getTime() / 1000,
      altitude: r.enhancedAltitude ?? r.altitude,
      power: r.power,
      spm:
        indoor || s?.sport === "running"
          ? r.cadence === 0
            ? 0
            : stepsPerMinute(r.cadence, r.fractionalCadence)
          : undefined,
      hr: r.heartRate,
    };
    if (indoor) records.push(sample);
    else if (r.positionLat != null && r.positionLong != null)
      fixes.push({
        ...sample,
        lat: r.positionLat * deg,
        lon: r.positionLong * deg,
      });
  }
  if (!indoor) return track(name, fixes, session);
  const end =
    s?.timestamp instanceof Date
      ? s.timestamp.getTime() / 1000
      : records.at(-1)?.t;
  const start =
    session?.start ??
    (end != null && session?.elapsed ? end - session.elapsed : records[0]?.t);
  // A device may stop emitting sensor records before the timer stops.
  const span = start != null && end != null ? positive(end - start) : undefined;
  const elapsed =
    session?.elapsed ??
    (span && span >= (session?.timer ?? 0) ? span : undefined);
  return indoorRun(
    name,
    subSport === "treadmill" ? "treadmill" : "indoorRunning",
    {
      ...session,
      start,
      elapsed,
      distance: session?.distance ?? lastDistance,
    },
    records,
  );
}

import { Decoder, Stream } from "@garmin/fitsdk";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import {
  heartRate,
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
export function fit(name: string, bytes: Uint8Array) {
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
  const deg = 180 / 2 ** 31;
  return track(
    name,
    (messages.recordMesgs ?? []).flatMap(
      ({
        positionLat,
        positionLong,
        timestamp,
        heartRate: bpm,
        cadence,
        fractionalCadence,
        power,
        enhancedAltitude,
        altitude,
      }) =>
        positionLat != null && positionLong != null && timestamp instanceof Date
          ? [
              {
                lat: positionLat * deg,
                lon: positionLong * deg,
                t: timestamp.getTime() / 1000,
                altitude: enhancedAltitude ?? altitude,
                power,
                spm:
                  s?.sport === "running"
                    ? cadence === 0
                      ? 0
                      : stepsPerMinute(cadence, fractionalCadence)
                    : undefined,
                ...(heartRate(bpm) == null ? {} : { hr: heartRate(bpm) }),
              },
            ]
          : [],
    ),
    s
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
          avgHr: heartRate(s.avgHeartRate),
          maxHr: heartRate(s.maxHeartRate),
          ...(hrZones ? { hrZones } : {}),
        }
      : undefined,
  );
}

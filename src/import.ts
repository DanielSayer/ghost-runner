import { Decoder, Stream } from "@garmin/fitsdk";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { track } from "./race";

export function gpx(name: string, xml: string) {
  if (/<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true)
    throw Error("Invalid GPX file.");
  const data = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    isArray: (tag) => ["trk", "trkseg", "trkpt"].includes(tag),
  }).parse(xml);
  const tracks = data.gpx?.trk;
  if (tracks?.length !== 1 || tracks[0].trkseg?.length !== 1)
    throw Error("Choose a GPX with one continuous track.");
  const points: { "@_lat": string; "@_lon": string; time: string }[] =
    tracks[0].trkseg[0].trkpt ?? [];
  return track(
    name,
    points.map((p) => ({
      lat: Number(p["@_lat"] || NaN),
      lon: Number(p["@_lon"] || NaN),
      t: Date.parse(p.time) / 1000,
    })),
  );
}
export function fit(name: string, bytes: Uint8Array) {
  const decoder = new Decoder(Stream.fromByteArray(bytes));
  if (!decoder.checkIntegrity()) throw Error("Invalid or incomplete FIT file.");
  const { messages, errors } = decoder.read({ convertDateTimesToDates: true });
  if (errors.length) throw Error("Could not decode this FIT activity.");
  const sessions = messages.sessionMesgs ?? [];
  const s = sessions.length === 1 ? sessions[0] : undefined;
  const positive = (v?: number) =>
    v != null && Number.isFinite(v) && v > 0 ? v : undefined;
  const deg = 180 / 2 ** 31;
  return track(
    name,
    (messages.recordMesgs ?? []).flatMap(
      ({ positionLat, positionLong, timestamp }) =>
        positionLat != null && positionLong != null && timestamp instanceof Date
          ? [
              {
                lat: positionLat * deg,
                lon: positionLong * deg,
                t: timestamp.getTime() / 1000,
              },
            ]
          : [],
    ),
    s
      ? {
          start:
            s.startTime instanceof Date
              ? s.startTime.getTime() / 1000
              : undefined,
          elapsed: positive(s.totalElapsedTime),
          timer: positive(s.totalTimerTime),
          distance: positive(s.totalDistance),
        }
      : undefined,
  );
}

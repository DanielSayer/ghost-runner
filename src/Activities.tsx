import { useMemo, useState } from "react";
import { View } from "react-native";
import { Trash2, Trophy } from "lucide-react-native";
import { T, Row, Button, useTheme } from "./theme";
import { Run, clock } from "./race";
import { courses, suggestions, mismatch } from "./catalog";

const date = (run: Run) =>
  new Date(run.start * 1000).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function Activities({
  runs,
  first,
  choose,
  start,
  remove,
  busy,
}: {
  runs: Run[];
  first?: Run;
  choose: (run?: Run) => void;
  start: (you: Run, ghost: Run) => void;
  remove: (run: Run) => void;
  busy: boolean;
}) {
  const c = useTheme();
  const groups = useMemo(() => courses(runs), [runs]);
  const [deleting, confirm] = useState<Run>();
  const { fastest, previous } = first ? suggestions(first, runs) : {};
  return (
    <>
      {first && (
        <Row style={{ gap: 10, marginTop: 8 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <T color={c.you}>
              You · {date(first)} · {clock(first.duration)}
            </T>
            <T color={c.sub}>
              {fastest
                ? "Choose a ghost below."
                : "Import another run on this course."}
            </T>
          </View>
          <Button
            label="Change your run"
            press={() => {
              confirm(undefined);
              choose();
            }}
          >
            <T>Change</T>
          </Button>
        </Row>
      )}
      {groups.map(({ runs: members, best }, index) => (
        <View key={index} style={{ marginTop: 22, gap: 10 }}>
          <Row>
            <T display size={23}>
              Course {index + 1} · {(members[0].distance / 1000).toFixed(2)} km
            </T>
            <T color={c.sub} size={13}>
              {members.length} {members.length === 1 ? "run" : "runs"}
            </T>
          </Row>
          <View
            style={{
              backgroundColor: c.panel,
              borderRadius: c.radius,
              paddingHorizontal: 16,
            }}
          >
            {members.map((r, i) => {
              const selected = r === first;
              const reason =
                first && !selected ? mismatch(first, r) : undefined;
              const role = selected
                ? "You"
                : first && !reason
                  ? [r === fastest && "Fastest", r === previous && "Previous"]
                      .filter(Boolean)
                      .join(" · ") || "Race ghost"
                  : "";
              const pb = members.length > 1 && best === r.duration;
              const title = date(r);
              const time = clock(r.duration);
              const showName = r.name.replace(/^0/, "") !== title;
              return (
                <View
                  key={i}
                  style={{
                    paddingVertical: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: c.line,
                  }}
                >
                  <Row style={{ gap: 6 }}>
                    <Button
                      label={[
                        title,
                        showName && r.name,
                        time,
                        pb && "Personal best",
                        role,
                        reason,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      style={{ flex: 1, alignItems: "stretch", gap: 5 }}
                      press={() => {
                        if (busy) return;
                        confirm(undefined);
                        if (selected) choose();
                        else if (first && !reason) start(first, r);
                        else choose(r);
                      }}
                    >
                      <Row style={{ flexWrap: "wrap", gap: 5 }}>
                        <T size={16} color={selected ? c.you : c.ink}>
                          {title}
                        </T>
                        <Row style={{ gap: 6 }}>
                          {pb && <Trophy color={c.you} size={15} />}
                          <T display size={26}>
                            {time}
                          </T>
                        </Row>
                      </Row>
                      {showName && (
                        <T color={c.sub} size={13}>
                          {r.name}
                        </T>
                      )}
                      <T color={c.sub} size={12}>
                        {(r.distance / 1000).toFixed(2)} km GPS ·{" "}
                        {r.watchTime ? "Elapsed time" : "GPS time"}
                      </T>
                      {r.session && (r.session.distance || r.session.timer) ? (
                        <T color={c.sub} size={12}>
                          {[
                            r.session.distance &&
                              (r.session.distance / 1000).toFixed(3) +
                                " km watch",
                            r.session.timer &&
                              clock(r.session.timer) + " timer",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </T>
                      ) : null}
                      {r.gpsStart == null && (
                        <T color={c.sub} size={12}>
                          Import the original again to refresh watch totals.
                        </T>
                      )}
                      {r.warning && (
                        <T color={c.warning} size={12}>
                          {r.warning}
                        </T>
                      )}
                      {(pb || role) && (
                        <Row
                          style={{
                            justifyContent: "flex-start",
                            gap: 10,
                            flexWrap: "wrap",
                          }}
                        >
                          {pb && (
                            <T size={13} color={c.you}>
                              Personal best
                            </T>
                          )}
                          {!!role && (
                            <T size={13} color={selected ? c.you : c.ghost}>
                              {role}
                            </T>
                          )}
                        </Row>
                      )}
                      {!!reason && (
                        <T size={12} color={c.warning}>
                          {reason} Tap to use as your run.
                        </T>
                      )}
                    </Button>
                    <Button label={"Delete " + r.name} press={() => confirm(r)}>
                      <Trash2 size={18} color={c.sub} />
                    </Button>
                  </Row>
                  {deleting === r && (
                    <View style={{ marginTop: 12 }}>
                      <T>
                        Remove {r.name} from this device’s library? The original
                        file stays intact.
                      </T>
                      <Row style={{ justifyContent: "flex-end", gap: 22 }}>
                        <Button label="Cancel" press={() => confirm(undefined)}>
                          <T>Cancel</T>
                        </Button>
                        <Button label="Confirm delete" press={() => remove(r)}>
                          <T color={c.warning}>Delete run</T>
                        </Button>
                      </Row>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

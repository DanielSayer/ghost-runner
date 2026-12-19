import { useMemo, useEffect, useRef, useState, ReactNode } from "react";
import { View, ScrollView, Pressable } from "react-native";
import { ChevronRight, Trash2, Trophy } from "lucide-react-native";
import { T, Row, Button, useTheme } from "./theme";
import { Run, clock } from "./race";
import { courses } from "./catalog";
import { date, runLabel } from "./runLabel";
import { ComparisonSheet } from "./ComparisonSheet";

const reveal = 88;
function SwipeRow({
  children,
  open,
  change,
  remove,
}: {
  children: ReactNode;
  open: boolean;
  change: (open: boolean) => void;
  remove: () => void;
}) {
  const c = useTheme();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [width, measure] = useState(0);
  useEffect(() => {
    if (!open) scroll.current?.scrollTo({ x: 0, animated: true });
  }, [open]);
  return (
    <View onLayout={(event) => measure(event.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          horizontal
          ref={scroll}
          showsHorizontalScrollIndicator={false}
          bounces={false}
          directionalLockEnabled
          decelerationRate="fast"
          snapToOffsets={[0, reveal]}
          onMomentumScrollEnd={(e) =>
            change(e.nativeEvent.contentOffset.x >= reveal / 2)
          }
          onScrollEndDrag={(e) => {
            if (e.nativeEvent.contentOffset.x >= reveal / 2) change(true);
          }}
        >
          <View style={{ width }}>{children}</View>
          <View
            style={{ width: reveal }}
            accessibilityElementsHidden={!open}
            importantForAccessibility={open ? "auto" : "no-hide-descendants"}
          >
            <Button
              label="Delete"
              press={remove}
              style={{ flex: 1, backgroundColor: c.destructive, gap: 5 }}
            >
              <Trash2 size={19} color={c.onAccent} />
              <T size={13} color={c.onAccent}>
                Delete
              </T>
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  );
}
export function Activities({
  runs,
  start,
  remove,
  busy,
  swiped,
  swipe,
}: {
  runs: Run[];
  start: (you: Run, ghost: Run) => void;
  remove: (run: Run) => void;
  busy: boolean;
  swiped?: Run;
  swipe: React.Dispatch<React.SetStateAction<Run | undefined>>;
}) {
  const c = useTheme();
  const groups = useMemo(() => courses(runs), [runs]);
  const [sheet, show] = useState<{ run: Run; deleting: boolean }>();
  function open(run: Run, deleting = false) {
    if (busy) return;
    swipe(undefined);
    show({ run, deleting });
  }
  return (
    <>
      {groups.map(({ runs: members, best }, index) => (
        <View key={index} style={{ marginTop: 24, gap: 12 }}>
          <Row style={{ alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
            <T display size={23}>
              Course {index + 1} {"\u00b7"}{" "}
              {(members[0].distance / 1000).toFixed(2)} km
            </T>
            <T color={c.sub} size={13}>
              {members.length} {members.length === 1 ? "run" : "runs"}
            </T>
          </Row>
          <View
            style={{
              backgroundColor: c.panel,
              borderRadius: c.radius,
              overflow: "hidden",
            }}
          >
            {members.map((r, i) => {
              const pb = members.length > 1 && best === r.duration;
              const title = date(r);
              const showName = runLabel(r) !== title;
              const time = clock(r.duration);
              return (
                <View
                  key={i}
                  style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}
                >
                  <SwipeRow
                    open={swiped === r}
                    change={(value) =>
                      swipe((current) =>
                        value ? r : current === r ? undefined : current,
                      )
                    }
                    remove={() => open(r, true)}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={[
                        title,
                        showName && r.name,
                        time,
                        pb && "Personal best",
                        "Choose ghost",
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      accessibilityActions={[
                        { name: "delete", label: "Delete run" },
                      ]}
                      onAccessibilityAction={(e) => {
                        if (e.nativeEvent.actionName === "delete")
                          open(r, true);
                      }}
                      onPress={() =>
                        swiped === r ? swipe(undefined) : open(r)
                      }
                      style={({ pressed }) => ({
                        padding: 16,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <Row style={{ gap: 12 }}>
                        <View style={{ flex: 1, gap: 5 }}>
                          <Row style={{ flexWrap: "wrap", gap: 5 }}>
                            <T size={17}>{title}</T>
                            <T display size={29}>
                              {time}
                            </T>
                          </Row>
                          {showName && (
                            <T size={13} color={c.sub}>
                              {r.name}
                            </T>
                          )}
                          <T color={c.sub} size={12}>
                            {(r.distance / 1000).toFixed(2)} km GPS ·{" "}
                            {r.watchTime ? "Elapsed" : "GPS time"}
                          </T>
                          {r.session &&
                          (r.session.distance || r.session.timer) ? (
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

                          {pb && (
                            <Row
                              style={{
                                justifyContent: "flex-start",
                                gap: 5,
                                marginTop: 4,
                              }}
                            >
                              <Trophy size={14} color={c.you} />
                              <T size={12} color={c.you}>
                                Personal best
                              </T>
                            </Row>
                          )}
                        </View>
                        <ChevronRight size={20} color={c.sub} />
                      </Row>
                    </Pressable>
                  </SwipeRow>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      {sheet && (
        <ComparisonSheet
          runs={runs}
          you={sheet.run}
          deleting={sheet.deleting}
          close={() => show(undefined)}
          start={(ghost) => {
            show(undefined);
            start(sheet.run, ghost);
          }}
          remove={() => {
            show(undefined);
            remove(sheet.run);
          }}
        />
      )}
    </>
  );
}

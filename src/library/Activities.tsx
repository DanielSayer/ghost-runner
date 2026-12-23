import { useMemo, useEffect, useRef, useState, ReactNode } from "react";
import { View, ScrollView, Pressable, useWindowDimensions } from "react-native";
import { TriangleAlert, ChevronRight, Trash2 } from "lucide-react-native";
import { router } from "expo-router";
import { Action, Card, T, Row, Button, useTheme } from "../ui/theme";
import { Run, clock } from "../engine/race";
import { identity } from "./catalog";
import { useSession } from "./session";
import { statistics } from "./history";
import { count, date, runLabel } from "./runLabel";
import { RouteThumb } from "../maps/RouteThumb";
import { tint } from "../ui/palettes";
import { ComparisonSheet } from "./ComparisonSheet";
import { ManageRun } from "./ManageRun";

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
              <T weight="semi" size={13} color={c.onAccent}>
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
  busy,
  swiped,
  swipe,
  onlyCourse,
}: {
  runs: Run[];
  start: (you: Run, ghost: Run) => void;

  busy: boolean;
  swiped?: Run;
  swipe: React.Dispatch<React.SetStateAction<Run | undefined>>;
  onlyCourse?: string;
}) {
  const c = useTheme();
  const { groups: allGroups, openCourse, targets } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const groups = useMemo(
    () => allGroups.filter((g) => !onlyCourse || g.id === onlyCourse),
    [allGroups, onlyCourse],
  );
  const [sheet, show] = useState<{ run: Run; deleting: boolean }>();
  function open(run: Run, deleting = false) {
    if (busy) return;
    swipe(undefined);
    show({ run, deleting });
  }
  return (
    <>
      {groups.map(({ runs: members, id, name }) => {
        const stats = statistics(members);
        return (
          <Card
            key={id}
            style={{ marginTop: 14, padding: 0, overflow: "hidden" }}
          >
            {!onlyCourse && (
              <Button
                label={`View course, ${name}, ${count(members.length, "attempt")}`}
                press={() => openCourse(id)}
                style={{ alignItems: "stretch", padding: 16 }}
              >
                <Row style={{ gap: 12 }}>
                  <RouteThumb run={members[0]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T weight="bold" size={17}>
                      {name}
                    </T>
                    <T size={13} color={c.sub}>
                      {count(members.length, "run")}, best {clock(stats.best)}
                    </T>
                  </View>
                  <ChevronRight size={20} color={c.sub} />
                </Row>
              </Button>
            )}
            {!onlyCourse && targets.plans[id] && (
              <Button
                label={`Open ${clock(targets.plans[id].goal)} target for ${name}`}
                press={() => openCourse(id, true)}
                style={{
                  backgroundColor: c.line,
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <T weight="bold" color={c.ghost}>
                  {clock(targets.plans[id].goal)} target plan
                </T>
                <ChevronRight color={c.ghost} size={16} />
              </Button>
            )}
            {(onlyCourse ? members : members.slice(0, 3)).map((r, i) => {
              const pb = stats.best === Math.round(r.duration);
              const title = date(r);
              const showName = runLabel(r) !== title;
              const time = clock(r.duration);
              return (
                <View key={identity(r)}>
                  {(!onlyCourse || i > 0) && (
                    <View
                      style={{
                        height: 1,
                        marginHorizontal: 16,
                        backgroundColor: c.line,
                      }}
                    />
                  )}
                  <SwipeRow
                    open={swiped === r}
                    change={(value) =>
                      swipe((current) =>
                        value ? r : current === r ? undefined : current,
                      )
                    }
                    remove={() => open(r, true)}
                  >
                    <Row>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={[
                          title,
                          showName && r.name,
                          time,
                          !r.watchTime && "GPS time",
                          pb && "Personal best",
                          r.warning,
                          "Activity summary",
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
                        onPress={() => {
                          if (swiped === r) return swipe(undefined);
                          swipe(undefined);
                          router.push({
                            pathname: "/summary",
                            params: { id: identity(r) },
                          });
                        }}
                        style={({ pressed }) => ({
                          flex: 1,
                          paddingVertical: 13,
                          paddingLeft: 16,
                          paddingRight: compact ? 8 : 12,
                          opacity: pressed ? 0.7 : 1,
                        })}
                      >
                        <Row
                          style={{
                            gap: 6,
                            flexWrap: "wrap",
                            justifyContent: "flex-start",
                          }}
                        >
                          <View
                            style={{
                              flexGrow: 1,
                              flexBasis: 106 * fontScale,
                              maxWidth: "100%",
                              gap: 3,
                            }}
                          >
                            <T weight="semi" size={15}>
                              {title}
                            </T>
                            {showName && (
                              <T size={13} color={c.sub}>
                                {r.name}
                              </T>
                            )}
                            <Row
                              style={{
                                justifyContent: "flex-start",
                                gap: 5,
                                flexWrap: "wrap",
                              }}
                            >
                              <T color={c.sub} size={13}>
                                {onlyCourse
                                  ? (stats.tied(r) ? "Tied " : "") +
                                    "#" +
                                    stats.rank(r)
                                  : clock((r.duration * 1000) / r.distance) +
                                    " /km"}
                                {!r.watchTime && ", GPS time"}
                              </T>
                              {r.warning && (
                                <TriangleAlert size={14} color={c.warning} />
                              )}
                            </Row>
                          </View>
                          <Row style={{ gap: 8 }}>
                            {pb && (
                              <View
                                style={{
                                  backgroundColor: tint(c.you),
                                  borderRadius: 9,
                                  paddingHorizontal: 7,
                                  paddingVertical: 2,
                                }}
                              >
                                <T weight="bold" size={11} color={c.you}>
                                  PB
                                </T>
                              </View>
                            )}
                            <T
                              display
                              size={compact || r.duration >= 3600 ? 18 : 20}
                            >
                              {time}
                            </T>
                          </Row>
                        </Row>
                      </Pressable>
                      <Action
                        kind="ghost"
                        label={`Race, choose ghost for ${title}, ${time}`}
                        text="Race"
                        press={() =>
                          swiped === r ? swipe(undefined) : open(r)
                        }
                        style={{
                          marginRight: 16,
                          paddingHorizontal: compact ? 11 : 15,
                        }}
                      />
                    </Row>
                  </SwipeRow>
                </View>
              );
            })}
          </Card>
        );
      })}
      {sheet?.deleting ? (
        <ManageRun run={sheet.run} deleting close={() => show(undefined)} />
      ) : (
        sheet && (
          <ComparisonSheet
            runs={runs}
            you={sheet.run}
            close={() => show(undefined)}
            start={(ghost) => {
              show(undefined);
              start(sheet.run, ghost);
            }}
          />
        )
      )}
    </>
  );
}

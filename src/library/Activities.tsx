import { useMemo, useEffect, useRef, useState, ReactNode } from "react";
import { View, ScrollView, Pressable, useWindowDimensions } from "react-native";
import {
  Ghost,
  TriangleAlert,
  ChevronRight,
  Trash2,
  Trophy,
} from "lucide-react-native";
import { router } from "expo-router";
import { T, Row, Button, useTheme } from "../ui/theme";
import { Run, clock } from "../engine/race";
import { identity } from "./catalog";
import { useSession } from "./session";
import { statistics } from "./history";
import { date, runLabel } from "./runLabel";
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
  const { groups: allGroups, openCourse } = useSession();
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
          <View key={id} style={{ marginTop: 18, gap: 4 }}>
            {!onlyCourse && (
              <Button
                label={`View course, ${name}, ${members.length} attempts`}
                press={() => openCourse(id)}
                style={{ alignItems: "stretch", minHeight: 48 }}
              >
                <Row style={{ gap: 12 }}>
                  <T display size={26} style={{ flex: 1 }}>
                    {name}
                  </T>
                  <Row style={{ gap: 4 }}>
                    <T size={13} color={c.you}>
                      View course
                    </T>
                    <ChevronRight size={16} color={c.you} />
                  </Row>
                </Row>
              </Button>
            )}
            <View
              style={{
                backgroundColor: c.panel,
                borderRadius: c.radius,
                overflow: "hidden",
              }}
            >
              {(onlyCourse ? members : members.slice(0, 3)).map((r, i) => {
                const pb = stats.best === Math.round(r.duration);
                const title = date(r);
                const showName = runLabel(r) !== title;
                const time = clock(r.duration);
                return (
                  <View
                    key={identity(r)}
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
                            padding: 16,
                            paddingRight: compact ? 8 : 16,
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
                                gap: 5,
                              }}
                            >
                              <T size={15}>{title}</T>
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
                                <T color={c.sub} size={12}>
                                  {onlyCourse
                                    ? (stats.tied(r) ? "Tied " : "") +
                                      "#" +
                                      stats.rank(r)
                                    : clock((r.duration * 1000) / r.distance) +
                                      " /km"}
                                </T>
                                {!r.watchTime && (
                                  <T size={12} color={c.sub}>
                                    GPS time
                                  </T>
                                )}
                                {r.warning && (
                                  <TriangleAlert size={14} color={c.warning} />
                                )}
                              </Row>
                            </View>
                            <Row style={{ gap: 5 }}>
                              {pb && <Trophy size={14} color={c.you} />}
                              <T
                                display
                                size={compact || r.duration >= 3600 ? 25 : 30}
                                color={pb ? c.you : c.ink}
                              >
                                {time}
                              </T>
                            </Row>
                          </Row>
                        </Pressable>
                        <Button
                          label={`Race, choose ghost for ${title}, ${time}`}
                          press={() =>
                            swiped === r ? swipe(undefined) : open(r)
                          }
                          style={{
                            marginRight: 12,
                            paddingHorizontal: compact ? 10 : 13,
                            borderRadius: 14,
                            backgroundColor: c.line,
                          }}
                        >
                          <Row style={{ gap: 6 }}>
                            <Ghost size={16} color={c.ghost} />
                            <T color={c.ghost} size={13}>
                              Race
                            </T>
                          </Row>
                        </Button>
                      </Row>
                    </SwipeRow>
                  </View>
                );
              })}
            </View>
          </View>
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

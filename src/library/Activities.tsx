import { useUnits } from "../ui/Appearance";
import { useMemo, useEffect, useRef, useState, ReactNode } from "react";
import {
  FlatList,
  View,
  ScrollView,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { TriangleAlert, Trash2 } from "lucide-react-native";
import { router } from "expo-router";
import { Action, Card, T, Row, Button, useTheme } from "../ui/theme";
import type { Run } from "../engine/recording";
import { clock } from "../engine/clock";
import { useScreenLayout } from "../ui/ScreenHeader";
import { identity } from "../engine/recording";
import { useLibrary } from "./session";
import { statistics } from "./history";
import { date, runLabel } from "./runLabel";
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
    <View
      style={{ minHeight: 80 }}
      onLayout={(event) => measure(event.nativeEvent.layout.width)}
    >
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
  history,
  header,
}: {
  runs: Run[];
  start: (you: Run, ghost: Run) => void;

  busy: boolean;
  swiped?: Run;
  swipe: React.Dispatch<React.SetStateAction<Run | undefined>>;
  onlyCourse?: string;
  history?: Run[];
  header?: ReactNode;
}) {
  const u = useUnits();
  const c = useTheme();
  const { groups, failed } = useLibrary();
  const layout = useScreenLayout();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const names = useMemo(
    () =>
      new Map(
        groups
          .filter((g) => g.named)
          .flatMap((g) => g.runs.map((r) => [r, g.name] as const)),
      ),
    [groups],
  );
  const members = groups.find((g) => g.id === onlyCourse)?.runs;
  const stats = useMemo(() => members && statistics(members), [members]);
  const [sheet, show] = useState<{ run: Run; deleting: boolean }>();
  function open(run: Run, deleting = false) {
    if (busy) return;
    swipe(undefined);
    show({ run, deleting });
  }
  function row(r: Run, i: number) {
    const pb = stats && stats.best === Math.round(r.duration);
    const title = date(r);
    const subtitle = [
      ...new Set(
        [
          runLabel(r) !== title ? r.name : undefined,
          history && names.get(r),
        ].filter(Boolean),
      ),
    ].join(" / ");
    const time = clock(r.duration);
    return (
      <View key={identity(r)}>
        {onlyCourse && i > 0 && (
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
          <Row
            style={
              history
                ? {
                    backgroundColor: c.panel,
                    borderRadius: c.radius,
                  }
                : undefined
            }
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[
                title,
                subtitle,
                time,
                !r.watchTime && "GPS time",
                pb && "Personal best",
                r.warning,
                "Activity summary",
              ]
                .filter(Boolean)
                .join(", ")}
              accessibilityActions={[{ name: "delete", label: "Delete run" }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === "delete") open(r, true);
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
                {history && <RouteThumb run={r} />}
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
                  {subtitle && (
                    <T size={13} color={c.sub}>
                      {subtitle}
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
                      {stats
                        ? (stats.tied(r) ? "Tied " : "") + "#" + stats.rank(r)
                        : u.distance(r.distance) +
                          " · " +
                          clock((r.duration * u.paceScale) / r.distance) +
                          " " +
                          u.per}
                      {!r.watchTime && ", GPS time"}
                    </T>
                    {r.warning && <TriangleAlert size={14} color={c.warning} />}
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
                  <T display size={compact || r.duration >= 3600 ? 18 : 20}>
                    {time}
                  </T>
                </Row>
              </Row>
            </Pressable>
            <Action
              kind="ghost"
              label={`Race, choose ghost for ${title}, ${time}`}
              text="Race"
              press={() => (swiped === r ? swipe(undefined) : open(r))}
              style={{
                marginRight: 16,
                paddingHorizontal: compact ? 11 : 15,
              }}
            />
          </Row>
        </SwipeRow>
      </View>
    );
  }
  return (
    <>
      {history ? (
        <FlatList
          data={history}
          keyExtractor={identity}
          renderItem={({ item, index }) => row(item, index)}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => swipe(undefined)}
          contentContainerStyle={{ ...layout, gap: 10 }}
          ListHeaderComponent={<>{header}</>}
          ListEmptyComponent={
            failed ? undefined : (
              <T color={c.sub}>
                {runs.length
                  ? "No runs match these filters."
                  : "Import a run to start your history."}
              </T>
            )
          }
        />
      ) : (
        <Card style={{ marginTop: 14, padding: 0, overflow: "hidden" }}>
          {members?.map(row)}
        </Card>
      )}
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

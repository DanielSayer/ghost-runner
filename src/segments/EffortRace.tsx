import { useMemo, useState } from "react";
import { FlatList, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronDown, Play } from "lucide-react-native";
import { clipEffort } from "../engine/effort";
import { compare, Run } from "../engine/race";
import { preciseTime, rangeLabel } from "../engine/stretch";
import { useSession } from "../library/session";
import { Action, Button, Card, Row, T, useTheme } from "../ui/theme";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { Choice, duration, isLoop, label, Result, windows } from "./model";
import { Preview } from "./SegmentEditor";

function Entry({
  item,
  role,
  press,
  disabled = false,
}: {
  item: Choice;
  role?: string;
  press: () => void;
  disabled?: boolean;
}) {
  const c = useTheme();
  const text = label(item);
  const time = preciseTime(duration(item));
  return (
    <Button
      disabled={disabled}
      label={[
        role,
        text,
        rangeLabel(item),
        time,
        item.uncertain ? "GPS gap" : "",
      ]
        .filter(Boolean)
        .join(", ")}
      press={press}
      style={{ alignItems: "stretch", paddingVertical: 9 }}
    >
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          {role && (
            <T size={13} weight="semi" color={role === "You" ? c.you : c.ghost}>
              {role}
            </T>
          )}
          <T weight="semi">{text}</T>
          <T size={13} color={c.sub}>
            {rangeLabel(item)}
          </T>
          {item.uncertain && (
            <T color={c.warning} size={13}>
              GPS gap · estimated
            </T>
          )}
        </View>
        <T display size={20}>
          {time}
        </T>
        {role && <ChevronDown size={18} color={c.sub} />}
      </Row>
    </Button>
  );
}

function PairPicker({ items, focus }: { items: Choice[]; focus?: Run }) {
  const { start } = useSession();
  const c = useTheme();
  const layout = useScreenLayout();
  const [you, setYou] = useState(
    () => items.find((item) => item.source === focus) ?? items[0],
  );
  const [ghost, setGhost] = useState(
    () =>
      items
        .filter((x) => x !== you)
        .sort(
          (a, b) =>
            Number(a.uncertain) - Number(b.uncertain) ||
            duration(a) - duration(b),
        )[0],
  );
  const [picker, pick] = useState<"You" | "Ghost">();
  const [error, fail] = useState("");
  const [preview, see] = useState(false);
  if (!you)
    return (
      <T color={c.sub}>
        No complete crossings found. Check the boundaries or GPS coverage.
      </T>
    );
  function race() {
    const a = clipEffort(you, label(you)),
      b = clipEffort(ghost, label(ghost));
    const verdict = compare(a, b);
    if (!verdict.matches) {
      fail(verdict.reason + " Choose another effort.");
      return;
    }
    start(a, b);
  }
  return (
    <>
      <Card style={{ gap: 6 }}>
        <Entry item={you} role="You" press={() => pick("You")} />
        {ghost ? (
          <>
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Entry item={ghost} role="Ghost" press={() => pick("Ghost")} />
            {error && <T color={c.warning}>{error}</T>}
            <Action
              kind="primary"
              label="Race efforts"
              icon={Play}
              press={race}
            />
            <Action
              kind="plain"
              label={preview ? "Hide boundaries" : "Check boundaries"}
              press={() => see(!preview)}
            />
            {preview &&
              [you, ghost].map((item, i) => (
                <View key={i} style={{ gap: 4 }}>
                  <T>
                    {i === 0 ? "You" : "Ghost"} · {rangeLabel(item)}
                  </T>
                  <Preview run={item.source} span={item} />
                </View>
              ))}
          </>
        ) : (
          <T color={c.sub}>
            One effort so far. Import another pass to race it.
          </T>
        )}
      </Card>
      {picker && (
        <Modal animationType="slide" onRequestClose={() => pick(undefined)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <FlatList
              data={items}
              contentContainerStyle={layout}
              ListHeaderComponent={
                <ScreenHeader
                  title={
                    picker === "You" ? "Choose your effort" : "Choose a ghost"
                  }
                  onBack={() => pick(undefined)}
                />
              }
              keyExtractor={(_, i) => String(i)}
              renderItem={({ item }) => (
                <View style={{ borderBottomWidth: 1, borderColor: c.line }}>
                  <Entry
                    item={item}
                    disabled={picker === "You" ? item === ghost : item === you}
                    press={() => {
                      if (picker === "You") setYou(item);
                      else setGhost(item);
                      fail("");
                      pick(undefined);
                    }}
                  />
                </View>
              )}
            />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

export function EffortRace({ result, focus }: { result: Result; focus?: Run }) {
  const [count, setCount] = useState(1);
  const items = useMemo(() => windows(result.efforts, count), [result, count]);
  const more = useMemo(
    () => isLoop(result.route) && windows(result.efforts, count + 1).length > 0,
    [result, count],
  );
  const c = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {(more || count > 1) && (
        <Row style={{ gap: 10 }}>
          <T weight="semi" style={{ flex: 1 }}>
            Laps per effort
          </T>
          <Action
            label="Fewer laps"
            text="−"
            disabled={count === 1}
            press={() => setCount(count - 1)}
          />
          <T display size={19}>
            {count}
          </T>
          <Action
            label="More laps"
            text="+"
            disabled={!more}
            press={() => setCount(count + 1)}
          />
        </Row>
      )}
      {count > 1 && (
        <T color={c.sub} size={13}>
          Consecutive laps include time spent stopped.
        </T>
      )}
      <PairPicker key={count} items={items} focus={focus} />
    </View>
  );
}

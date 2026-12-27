import { useUnits } from "../ui/Appearance";
import { useState } from "react";
import { FlatList, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronDown, Play } from "lucide-react-native";
import { clipEffort } from "../engine/effort";
import { compare, compatibleDistances } from "../engine/alignment";
import type { Run } from "../engine/recording";
import { preciseTime } from "../engine/stretch";
import { useSessionNavigation } from "../library/session";
import { Action, Button, Card, Row, T, useTheme } from "../ui/theme";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { best, Choice, duration, label } from "./model";
import { Preview } from "./SegmentEditor";

function compatibleLength(a: Choice, b: Choice) {
  return compatibleDistances(a.to - a.from, b.to - b.from);
}
function chooseGhost(items: Choice[], you: Choice) {
  const ranked = items
    .filter((x) => x !== you)
    .sort(
      (a, b) =>
        Number(a.uncertain) - Number(b.uncertain) || duration(a) - duration(b),
    );
  return ranked.find((x) => compatibleLength(you, x)) ?? ranked[0];
}
function Entry({
  item,
  role,
  press,
  disabled = false,
  note,
}: {
  item: Choice;
  role?: string;
  press: () => void;
  disabled?: boolean;
  note?: string;
}) {
  const u = useUnits();
  const c = useTheme();
  const text = label(item);
  const time = preciseTime(duration(item));
  return (
    <Button
      disabled={disabled}
      label={[
        role,
        text,
        u.range(item),
        time,
        item.uncertain ? "GPS estimate" : "",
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
            {u.range(item)}
          </T>
          {note && (
            <T size={13} color={c.you}>
              {note}
            </T>
          )}
          {item.uncertain && (
            <T color={c.warning} size={13}>
              GPS estimate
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

export function EffortRace({
  items,
  focus,
  title,
}: {
  items: Choice[];
  focus?: Run;
  title: string;
}) {
  const { start } = useSessionNavigation();
  const u = useUnits();
  const c = useTheme();
  const layout = useScreenLayout();
  const [you, setYou] = useState(
    () => items.find((item) => item.source === focus) ?? items[0],
  );
  const [ghost, setGhost] = useState(() => chooseGhost(items, you));
  const [picker, pick] = useState<"You" | "Ghost">();
  const [error, fail] = useState("");
  const [preview, see] = useState(false);
  if (!you)
    return (
      <T color={c.sub}>
        No complete crossings found. Check the boundaries or GPS coverage.
      </T>
    );
  const winner = best(items);
  const fastest = winner && duration(winner);
  function race() {
    const a = clipEffort({ ...you, title }, label(you)),
      b = clipEffort({ ...ghost, title }, label(ghost));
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
        <Entry
          item={you}
          role={ghost ? "You" : undefined}
          press={() => {
            if (ghost) pick("You");
          }}
        />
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
                    {i === 0 ? "You" : "Ghost"} · {u.range(item)}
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
      {picker && ghost && (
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
              renderItem={({ item }) => {
                const opposite = picker === "You" ? ghost : you;
                const compatible = compatibleLength(item, opposite);
                return (
                  <View style={{ borderBottomWidth: 1, borderColor: c.line }}>
                    <Entry
                      item={item}
                      note={
                        !compatible
                          ? "Different GPS length"
                          : !item.uncertain && duration(item) === fastest
                            ? "Fastest"
                            : undefined
                      }
                      disabled={
                        item === opposite || (picker === "Ghost" && !compatible)
                      }
                      press={() => {
                        if (picker === "You") {
                          setYou(item);
                          if (!compatible) setGhost(chooseGhost(items, item));
                        } else setGhost(item);
                        fail("");
                        pick(undefined);
                      }}
                    />
                  </View>
                );
              }}
            />
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}

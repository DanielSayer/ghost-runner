import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft, ChevronRight, Pin, PinOff, X } from "lucide-react-native";
import { router } from "expo-router";
import { Sheet } from "../ui/Sheet";
import { Action, IconButton, Row, T, useTheme } from "../ui/theme";
import { useSessionNavigation } from "../library/session";
import { identity } from "../engine/recording";
import { date } from "../library/runLabel";
import { Badge, rarity } from "./Badge";
import type { Medal } from "./ledger";

export function hidden(m: Medal) {
  return !m.run && m.category === "Secrets";
}
export function progress(m: Medal) {
  return (
    (Math.floor(m.progress * 100) / 100).toLocaleString("en-AU") +
    " / " +
    m.target.toLocaleString("en-AU", { maximumFractionDigits: 4 }) +
    " " +
    m.unit
  );
}
function hint(m: Medal) {
  if (m.description.includes("km"))
    return "The digits on your distance display matter.";
  if (m.description.includes("Start")) return "Keep an eye on the clock.";
  if (m.description.includes("medals"))
    return "One run can earn more than one reward.";
  if (m.description.includes("month"))
    return "Take a closer look at the calendar.";
  return "Sometimes history repeats itself.";
}
const quotes: Record<string, string> = {
  "Back From the Dead": "You were never really out of it.",
  Everest: "And you didn’t even need an oxygen tank.",
  Metronome: "Are you sure you’re human?",
  Heartbreak: "You’ll be thinking about that one tonight.",
  "Not Found": "The kilometre you requested could not be found.",
  "Sleigh Bells": "The reindeer had the day off.",
  "Seven Days": "Turns out every day is a run day.",
  "It Begins": "Every ghost has an origin story.",
  Ghostbuster: "Who you gonna call?",
  "The Holy Grail": "You just beat the best bits of yourself.",
  "A Small World": "Back where you started, give or take a few streets.",
  "The Comeback": "The hardest part was lacing up again.",
  "The Full Calendar": "A run for every page of the calendar.",
  "Last Laugh": "That was a good time to find another gear.",
  "The Meaning of Life": "We checked. It really is 42.",
  "The Wall": "You went looking for the wall and found a door.",
  "A Glitch in the Matrix": "Same course. Same second. Different day.",
  "Human Stopwatch": "Three splits. One time.",
  "Leap of Faith": "See you in four years.",
  Photofinish: "Good thing somebody brought a stopwatch.",
};
function Birthday({
  birthday,
  change,
}: {
  birthday?: string;
  change: (v?: string) => void;
}) {
  const c = useTheme();
  const [value, set] = useState(birthday?.split("-").reverse().join("/") ?? "");
  const [day, month] = value.split("/").map(Number);
  const valid =
    /^\d{1,2}\/\d{1,2}$/.test(value) &&
    month > 0 &&
    month <= 12 &&
    day > 0 &&
    day <= new Date(2000, month, 0).getDate();
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        <TextInput
          accessibilityLabel="Birthday, day slash month"
          placeholder="DD/MM"
          placeholderTextColor={c.sub}
          style={{
            flex: 1,
            minWidth: 0,
            color: c.ink,
            backgroundColor: c.bg,
            borderRadius: 14,
            padding: 14,
          }}
          value={value}
          maxLength={5}
          onChangeText={set}
        />
        <Action
          label="Save"
          disabled={!valid}
          press={() => change(month + "-" + day)}
        />
        {birthday && (
          <Action
            label="Clear"
            kind="plain"
            press={() => {
              set("");
              change();
            }}
          />
        )}
      </Row>
      <T color={c.sub}>Day and month only. Kept on this device.</T>
    </View>
  );
}
export function Detail({
  medal: m,
  family,
  select,
  close,
  pins,
  pin,
  birthday,
  change,
  editable,
  share,
}: {
  medal: Medal;
  family: Medal[];
  select: (m: Medal) => void;
  close: () => void;
  pins: string[];
  pin: (titles: string[]) => void;
  birthday?: string;
  change: (v?: string) => void;
  editable: boolean;
  share: (m: Medal) => void;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    { start } = useSessionNavigation();
  const index = family.indexOf(m),
    secret = hidden(m),
    pinned = pins.includes(m.title);
  const run = m.run,
    ghost = m.ghost;
  function arrow(step: number) {
    const dest = family[index + step];
    return dest ? (
      <IconButton
        bare
        icon={step > 0 ? ChevronRight : ChevronLeft}
        label={step > 0 ? "Next tier" : "Previous tier"}
        press={() => select(dest)}
      />
    ) : (
      <View style={{ width: 44 }} />
    );
  }
  return (
    <Sheet
      close={close}
      header={(dismiss) => (
        <Row>
          <T color={c.sub} weight="semi">
            {family.length > 1
              ? m.family + "  ·  " + (index + 1) + " / " + family.length
              : m.category}
          </T>
          <IconButton bare icon={X} label="Close" press={() => dismiss()} />
        </Row>
      )}
    >
      {(dismiss) => (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 20,
            gap: 14,
          }}
        >
          <Row>
            {arrow(-1)}
            <Badge medal={m} size={158} />
            {arrow(1)}
          </Row>
          <View style={{ alignItems: "center", gap: 7 }}>
            <T color={run ? c.you : c.sub} weight="bold">
              {secret ? "Hidden" : rarity(m)}
              {run ? "  ·  " + date(run) : "  ·  Locked"}
            </T>
            <T display size={25} style={{ textAlign: "center" }}>
              {secret ? "Secret medal" : m.title}
            </T>
            <T size={16} style={{ textAlign: "center" }}>
              {secret ? hint(m) : m.description}
            </T>
            {run && quotes[m.title] && (
              <T color={c.ghost} style={{ textAlign: "center" }}>
                “{quotes[m.title]}”
              </T>
            )}
            {!run && m.target > 1 && (
              <>
                <View
                  style={{
                    width: "80%",
                    backgroundColor: c.line,
                    height: 6,
                    borderRadius: 3,
                    marginTop: 8,
                  }}
                >
                  <View
                    style={{
                      width: ((100 * m.progress) / m.target +
                        "%") as `${number}%`,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: c.you,
                    }}
                  />
                </View>
                <T color={c.sub}>{progress(m)}</T>
              </>
            )}
          </View>
          {m.title === "Happy Birthday to Me" && editable && (
            <Birthday birthday={birthday} change={change} />
          )}
          {run && (
            <>
              {editable && (
                <Action
                  kind="primary"
                  icon={pinned ? PinOff : Pin}
                  label={
                    pinned
                      ? "Unpin from cabinet"
                      : pins.length === 3
                        ? "Unpin a medal to make room"
                        : "Pin to cabinet"
                  }
                  disabled={!pinned && pins.length === 3}
                  press={() =>
                    pin(
                      pinned
                        ? pins.filter((t) => t !== m.title)
                        : [...pins, m.title],
                    )
                  }
                />
              )}
              <Action
                label="Share medal"
                press={() => dismiss(() => share(m))}
              />
              {ghost && (
                <Action
                  label="Replay race"
                  press={() => dismiss(() => start(run, ghost))}
                />
              )}
              {(m.editions.length > 1
                ? m.editions.slice().reverse()
                : [run]
              ).map((r) => (
                <Action
                  key={identity(r)}
                  kind="plain"
                  label={
                    m.editions.length > 1
                      ? "View run · " + date(r)
                      : "View earning run"
                  }
                  press={() =>
                    dismiss(() =>
                      router.push({
                        pathname: "/summary",
                        params: { id: identity(r) },
                      }),
                    )
                  }
                />
              ))}
            </>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}

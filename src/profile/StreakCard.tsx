import { useEffect, useMemo, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { Flame, Share2 } from "lucide-react-native";
import { G, Path, Text } from "react-native-svg";
import { weeklyStreak } from "../achievements/calendar";
import mark from "../brand/mark.json";
import { useLibrary } from "../library/session";
import { ImageShare } from "../share/ImageShare";
import { Button, Card, Row, T, useTheme } from "../ui/theme";

function useLocalDate() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(
      () => setNow(new Date()),
      next.getTime() - Date.now(),
    );
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(new Date());
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [now]);
  return now;
}

function weeks(n: number) {
  return n + (n === 1 ? " week" : " weeks");
}

export function StreakCard() {
  const c = useTheme();
  const { runs, busy, failed } = useLibrary();
  const now = useLocalDate();
  const { current, longest, covered } = useMemo(
    () => weeklyStreak(runs, now),
    [runs, now],
  );
  const [sharing, share] = useState(false);
  if (failed || (busy && !runs.length)) return null;

  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ gap: 12 }}>
        <Flame
          size={28}
          color={current ? c.you : c.sub}
          fill={current ? c.you : "none"}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <T display size={21}>
            {current ? current + "-week streak" : "Weekly streak"}
          </T>
          {longest > 0 && <T color={c.sub}>Longest · {weeks(longest)}</T>}
        </View>
        {current > 0 && (
          <Button
            label="Share weekly streak"
            press={() => share(true)}
            style={{ borderRadius: 22, backgroundColor: c.bg }}
          >
            <Share2 size={20} color={c.you} />
          </Button>
        )}
      </Row>
      <T color={covered ? c.you : c.sub}>
        {covered
          ? "Run saved for this week"
          : current
            ? "This week is open through Sunday."
            : longest
              ? "Save a run from this week to start again."
              : "Save one run each week, Monday to Sunday."}
      </T>
      {sharing && current > 0 && (
        <ImageShare
          title="Share streak"
          caption="Only your streak, longest streak and Ghost Runner branding are included."
          close={() => share(false)}
        >
          {(height) => (
            <StreakImage height={height} current={current} longest={longest} />
          )}
        </ImageShare>
      )}
    </Card>
  );
}

function StreakImage({
  height,
  current,
  longest,
}: {
  height: number;
  current: number;
  longest: number;
}) {
  const c = useTheme();
  const font = {
    fontFamily: Platform.OS === "web" ? "Arial" : c.bold,
    fontWeight: Platform.OS === "web" ? ("bold" as const) : ("normal" as const),
    textAnchor: "middle" as const,
    x: 540,
  };
  return (
    <G transform={`translate(0 ${(height - 1080) / 2})`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Path
          key={i}
          d={`M-50 ${380 + i * 38} Q540 ${-50 + i * 38} 1130 ${220 + i * 38}`}
          stroke={c.ghost}
          strokeWidth={5}
          opacity={0.28}
          fill="none"
        />
      ))}
      <G transform="translate(423 62) scale(4.7)">
        <Path d={mark.body} fill={c.you} stroke={c.bg} strokeWidth={3} />
        <Path
          d={mark.eyes}
          stroke={c.bg}
          strokeWidth={3.8}
          strokeLinecap="round"
        />
      </G>
      <Text
        {...font}
        y={610}
        fontSize={current >= 1000 ? 300 : 360}
        fill={c.you}
      >
        {current}
      </Text>
      <Text {...font} y={725} fontSize={94} fill={c.ink}>
        week streak
      </Text>
      <Text {...font} y={823} fontSize={50} fill={c.ghost}>
        {"Longest · " + weeks(longest)}
      </Text>
      <Text {...font} y={990} fontSize={46} fill={c.ink}>
        Ghost Runner
      </Text>
    </G>
  );
}

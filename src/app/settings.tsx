import { router, useLocalSearchParams } from "expo-router";
import Constants from "expo-constants";
import { installed } from "../installed";
import { useState, useEffect } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ChevronRight,
  Link2,
  Palette as Brush,
  Map as MapIcon,
  Ruler,
  Play,
  Shield,
  Database,
  CircleHelp,
  Check,
  Wrench,
} from "lucide-react-native";
import { Action, Card, Segmented, Row, T, useTheme } from "../ui/theme";
import { choices, splitLabel, type Preferences } from "../settings/preferences";
import { MapChoices } from "../maps/MapChoices";
import { mapLabels } from "../maps/basemap";
import { DataSettings } from "../settings/DataSettings";
import { ProviderImport } from "../imports/ProviderImport";
import { ImportChecks } from "../imports/sync/ImportChecks";
import { corosProvider } from "../imports/coros/corosAuth";

import { Screen } from "../ui/Screen";
import Svg, { Path, Circle } from "react-native-svg";
import { useAppearance } from "../ui/Appearance";
import { palettes, type Palette } from "../ui/palettes";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";

function Preview({ palette: p }: { palette: Palette }) {
  const route = "M0 49 Q30 49 50 32 T92 29 T160 15";
  return (
    <Svg
      width="100%"
      height={58}
      viewBox="0 0 160 58"
      preserveAspectRatio="xMidYMid slice"
      style={{ backgroundColor: p.terrain }}
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Path
          key={i}
          d="M-5 24 Q42 -16 88 12 T170 0"
          transform={`translate(0 ${i * 10 - 12})`}
          stroke={p.contour}
          opacity={0.45}
          fill="none"
        />
      ))}
      <Path d={route} stroke={p.bg} strokeWidth={7} fill="none" />
      <Path d={route} stroke={p.sub} strokeWidth={2} fill="none" />
      {(
        [
          [50, 32, p.ghost],
          [117, 25, p.you],
        ] as const
      ).map(([x, y, fill]) => (
        <Circle
          key={fill}
          cx={x}
          cy={y}
          r={8}
          fill={fill}
          stroke={p.bg}
          strokeWidth={3}
        />
      ))}
    </Svg>
  );
}
function Themes() {
  const c = useTheme();
  const { update } = useAppearance();
  const { width, fontScale } = useWindowDimensions();
  return (
    <View
      accessibilityRole="radiogroup"
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 12,
      }}
    >
      {palettes.map((p) => {
        const selected = c === p;
        return (
          <Pressable
            key={p.name}
            accessibilityRole="radio"
            accessibilityLabel={p.name}
            accessibilityState={{ checked: selected }}
            onPress={() => update({ theme: p.name })}
            style={({ pressed }) => ({
              width: width / fontScale < 285 ? "100%" : "48.5%",
              borderRadius: c.radius,
              overflow: "hidden",
              borderColor: selected ? c.you : c.line,
              borderWidth: 2,
              backgroundColor: p.bg,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Preview palette={p} />
            <Row style={{ paddingHorizontal: 12, minHeight: 46, gap: 4 }}>
              <T
                weight="semi"
                color={p.ink}
                size={15}
                style={{ flexShrink: 1 }}
              >
                {p.name}
              </T>
              {selected && (
                <View
                  style={{
                    backgroundColor: p.you,
                    padding: 3,
                    borderRadius: 14,
                  }}
                >
                  <Check size={15} color={p.onAccent} strokeWidth={3} />
                </View>
              )}
            </Row>
          </Pressable>
        );
      })}
    </View>
  );
}

const pages = [
  ["Connections", Link2],
  ["Appearance", Brush],
  ["Maps", MapIcon],
  ["Units", Ruler],
  ["Replay", Play],
  ["Privacy", Shield],
  ["Data", Database],
  ["Troubleshooting", Wrench],
  ["Help", CircleHelp],
] as const;
function Choice({ field, title }: { field: keyof Preferences; title: string }) {
  const { prefs, update } = useAppearance();
  const options = choices[field].map((value) => ({
    value,
    label: field === "split" ? splitLabel(Number(value), true) : undefined,
    text:
      field === "speed"
        ? value + "×"
        : field === "split"
          ? splitLabel(Number(value))
          : field === "pace"
            ? "/" + value
            : value === "overview"
              ? "Overview"
              : value === "follow"
                ? "Follow"
                : String(value),
  }));
  if (typeof options[0].value === "number")
    options.sort((a, b) => Number(a.value) - Number(b.value));
  return (
    <View style={{ gap: 9 }}>
      <T weight="semi" size={16}>
        {title}
      </T>
      <Segmented
        role="radio"
        value={prefs[field]}
        change={(v) => update({ [field]: v })}
        options={options}
      />
    </View>
  );
}
function CorosConnection() {
  const [provider] = useState(corosProvider);
  const [last, setLast] = useState("Checking…");
  useEffect(() => {
    void provider.lastImport().then(
      (value) =>
        setLast(
          value === null
            ? "No record"
            : new Date(Number(value)).toLocaleString("en-AU"),
        ),
      () => setLast("Unavailable"),
    );
  }, [provider]);
  return (
    <>
      <T>Last successful import on this device · {last}</T>
      <ProviderImport provider={provider} />
    </>
  );
}

function Connections() {
  return (
    <>
      <T display size={22}>
        COROS
      </T>
      {!installed ? (
        <>
          <T>
            Direct connection needs an installed build. You can import FIT files
            here.
          </T>
          <Action label="Import files" press={() => router.push("/import")} />
        </>
      ) : (
        <CorosConnection />
      )}
    </>
  );
}
function Help() {
  const [failed, fail] = useState(false);
  return (
    <>
      <Action
        label="Import guides and files"
        press={() => router.push("/import")}
      />
      <Card style={{ gap: 8 }}>
        <T weight="bold" size={17}>
          How courses match
        </T>
        <T>
          Runs need to cover the same route in the same direction. Each attempt
          must match every other run on that course. GPS gaps, detours or
          different start points can prevent a match.
        </T>
        <T>For just the shared stretch, open Segments.</T>
      </Card>
      <Action
        label="Give feedback on GitHub"
        press={() =>
          Linking.openURL(
            "https://github.com/DanielSayer/ghost-runner/issues/new",
          ).catch(() => fail(true))
        }
      />
      <T>
        {failed ? "Couldn’t open GitHub. " : ""}Repository access may be
        required. Keep private routes out of issues.
      </T>
      <T>Ghost Runner {Constants.expoConfig?.version}</T>
    </>
  );
}
export default function Settings() {
  const layout = useScreenLayout(),
    c = useTheme();
  const { prefs: p, error, update } = useAppearance();
  const { page } = useLocalSearchParams<{ page?: string }>();
  const title = pages.find(([name]) => page === name)?.[0];
  const details = [
    "COROS",
    c.name,
    p.online === "Off" ? "Offline" : mapLabels[p.map],
    p.distance + " · min/" + p.pace + " · " + p.elevation,
    p.speed + "× · " + p.ghost + " ghost",
    "Sharing and online maps",
    "Backup, restore and duplicates",
    "Automatic import checks",
    "Import guides and feedback",
  ];
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ ...layout, gap: 20 }}>
        <ScreenHeader title={title ?? "Settings"} />
        {!!error && <T color={c.warning}>{error}</T>}
        {!title && (
          <Card style={{ paddingVertical: 3 }}>
            {pages.map(([name, Icon], i) => (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityLabel={name}
                onPress={() =>
                  router.push({ pathname: "/settings", params: { page: name } })
                }
                style={({ pressed }) => ({
                  minHeight: 73,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 15,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.line,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Icon color={c.you} size={21} />
                <View style={{ flex: 1, gap: 3 }}>
                  <T weight="semi" size={17}>
                    {name}
                  </T>
                  <T color={c.sub} size={13}>
                    {details[i]}
                  </T>
                </View>
                <ChevronRight size={18} color={c.sub} />
              </Pressable>
            ))}
          </Card>
        )}
        {title === "Appearance" && <Themes />}
        {title === "Maps" && (
          <>
            <Choice field="online" title="Online maps" />
            <T color={c.sub}>
              Street maps share the viewed area with the map provider.
            </T>
            {p.online === "On" &&
              (!installed ? (
                <>
                  <Segmented
                    role="radio"
                    value={p.map === "Route" ? "Route" : "Streets"}
                    change={(map: "Streets" | "Route") => update({ map })}
                    options={[
                      { value: "Streets", text: "Streets" },
                      { value: "Route", text: "Routes only" },
                    ]}
                  />
                  <T color={c.sub}>Street styles require an installed build.</T>
                </>
              ) : (
                <Card>
                  <T display size={18}>
                    Map style
                  </T>
                  <MapChoices value={p.map} change={(map) => update({ map })} />
                  <T color={c.sub} size={13}>
                    Auto matches your theme.
                  </T>
                </Card>
              ))}
          </>
        )}
        {title === "Units" && (
          <>
            <Choice field="distance" title="Distance" />
            <Choice field="pace" title="Pace in minutes" />
            <Choice field="elevation" title="Elevation" />
            <T color={c.sub}>
              Target plans and course analysis keep their original kilometre
              sections.
            </T>
          </>
        )}
        {title === "Replay" && (
          <>
            <Choice field="speed" title="Playback speed" />
            <Choice field="ghost" title="Suggested ghost" />
            <Choice field="split" title="Analysis splits" />
            <Choice field="camera" title="Street map camera" />
            <T color={c.sub}>
              Used for new replays. If there’s no previous match, we suggest the
              fastest one.
            </T>
          </>
        )}
        {title === "Privacy" && (
          <>
            <Choice field="share" title="Run export default" />
            <Choice field="hide" title="Hide start and finish in GPX" />
            <T color={c.sub}>
              Hides recorded points within 200 m of either end, including return
              visits. The remaining shape can still reveal locations. Summaries
              and videos never include GPS. Backups always contain full
              recordings.
            </T>
            <Choice field="online" title="Online maps" />
            <T color={c.sub}>
              Street maps can send the viewed area to map providers. Turn off to
              draw routes locally. COROS and external links still use the
              internet.
            </T>
          </>
        )}
        {title === "Connections" && <Connections />}
        {title === "Data" && <DataSettings />}
        {title === "Troubleshooting" && <ImportChecks />}
        {title === "Help" && <Help />}
      </ScrollView>
    </Screen>
  );
}

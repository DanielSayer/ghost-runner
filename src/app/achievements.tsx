import { useLocalSearchParams } from "expo-router";
import { identity } from "../engine/recording";
import { useState } from "react";
import { FlatList, ScrollView, View, useWindowDimensions } from "react-native";
import { ShareCard } from "../achievements/ShareCard";
import { Plus, Share2 } from "lucide-react-native";
import { Screen } from "../ui/Screen";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import {
  IconButton,
  Button,
  Card,
  Loading,
  Row,
  T,
  useTheme,
} from "../ui/theme";
import { Badge } from "../achievements/Badge";
import { Detail, hidden, progress } from "../achievements/Detail";
import { useCabinet } from "../achievements/useCabinet";
import type { Medal } from "../achievements/ledger";
import { objectives } from "../achievements/catalogue";

const categories = ["Recent", "Milestones", ...Object.keys(objectives)];
export default function Achievements() {
  const c = useTheme(),
    layout = useScreenLayout(),
    { fontScale, width } = useWindowDimensions();
  const { value, profile, save, error, failure } = useCabinet();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [selected, select] = useState<string>(),
    [filter, show] = useState("");
  const [sharing, share] = useState<"cabinet" | Medal>();
  const [tip, setTip] = useState(false);
  const columns = fontScale > 1.25 || width < 350 ? 2 : 3;
  if (!value)
    return (
      <Screen>
        <View style={layout}>
          <ScreenHeader title="Achievements" />
          {failure && <T>Couldn’t calculate medals. Reopen to retry.</T>}
        </View>
        {!failure && <Loading />}
      </Screen>
    );
  const { medals, earned } = value;
  const medal = medals.find((m) => m.title === selected);
  const earnedMedals = medals
    .filter((m) => m.run)
    .sort((a, b) => b.run!.start - a.run!.start);
  const pins = (profile?.pins ?? []).flatMap((t) =>
    earnedMedals.filter((m) => m.title === t),
  );
  const batch = id
    ? earnedMedals.filter(
        (m) =>
          identity(m.run!) === id || m.editions.some((r) => identity(r) === id),
      )
    : [];
  const category =
    filter || (batch.length ? "This run" : earned ? "Recent" : "Milestones");
  const byFamily = new Map<string, Medal[]>();
  for (const m of medals)
    byFamily.set(m.family, [...(byFamily.get(m.family) ?? []), m]);
  const rows =
    category === "This run"
      ? batch
      : category === "Recent"
        ? earnedMedals
        : category === "Milestones"
          ? Array.from(byFamily.values())
              .filter((ms) => ms.length > 1)
              .map((ms) => ms.find((m) => !m.run) ?? ms.at(-1)!)
          : medals.filter((m) => m.category === category);
  function open(m: Medal) {
    select(m.title);
    setTip(false);
  }
  return (
    <Screen>
      <FlatList
        key={columns}
        numColumns={columns}
        contentContainerStyle={layout}
        data={rows}
        keyExtractor={(m) => m.title}
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 8 }}>
            <ScreenHeader
              title="Achievements"
              action={
                pins.length ? (
                  <IconButton
                    icon={Share2}
                    label="Share cabinet"
                    press={() => share("cabinet")}
                  />
                ) : undefined
              }
              subtitle={earned + " of " + medals.length + " earned"}
            />
            <Card style={{ gap: 14 }}>
              <Row>
                <T display size={19}>
                  Trophy cabinet
                </T>
                <T color={c.sub}>{pins.length} / 3</T>
              </Row>
              <Row>
                {[0, 1, 2].map((i) => {
                  const m = pins[i];
                  return (
                    <Button
                      key={i}
                      style={{ flex: 1, gap: 6 }}
                      label={m?.title ?? "Choose a medal"}
                      press={() => {
                        if (m) open(m);
                        else {
                          show(earned ? "Recent" : "Milestones");
                          setTip(true);
                        }
                      }}
                    >
                      {m ? (
                        <Badge medal={m} size={78} />
                      ) : (
                        <View
                          style={{
                            height: 72,
                            width: 72,
                            alignItems: "center",
                            justifyContent: "center",
                            borderColor: c.sub,
                            borderRadius: 36,
                            borderWidth: 1,
                            borderStyle: "dashed",
                          }}
                        >
                          <Plus color={c.sub} />
                        </View>
                      )}
                      <T fit weight="semi" size={12} color={m ? c.ink : c.sub}>
                        {m?.title ?? "Pin medal"}
                      </T>
                    </Button>
                  );
                })}
              </Row>
              {(!earned || tip || !pins.length) && (
                <T color={c.sub} style={{ textAlign: "center" }}>
                  {earned
                    ? "Open an earned medal below to pin it."
                    : "Import a run to earn your first medal."}
                </T>
              )}
              {error && (
                <T color={c.warning}>
                  Couldn’t save or load your cabinet. Reopen to retry.
                </T>
              )}
            </Card>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {(batch.length ? ["This run", ...categories] : categories)
                .filter((k) => earned || k !== "Recent")
                .map((k) => (
                  <Button
                    key={k}
                    label={k}
                    selected={category === k}
                    press={() => show(k)}
                    style={{
                      backgroundColor: category === k ? c.you : c.panel,
                      paddingHorizontal: 15,
                      borderRadius: 22,
                    }}
                  >
                    <T
                      weight="semi"
                      color={category === k ? c.onAccent : c.ink}
                    >
                      {k}
                    </T>
                  </Button>
                ))}
            </ScrollView>
          </View>
        }
        renderItem={({ item: m }) => {
          const title = hidden(m)
            ? "Secret medal"
            : category === "Milestones"
              ? m.family
              : m.title;
          return (
            <Button
              label={title + (m.run ? ", earned" : ", locked")}
              style={{
                width: (100 / columns + "%") as `${number}%`,
                paddingVertical: 12,
                paddingHorizontal: 4,
                gap: 6,
                justifyContent: "flex-start",
              }}
              press={() => open(m)}
            >
              <Badge medal={m} />
              <T weight="semi" style={{ textAlign: "center" }}>
                {title}
              </T>
              {!m.run && m.target > 1 && (
                <T color={c.sub} size={12} style={{ textAlign: "center" }}>
                  {progress(m)}
                </T>
              )}
            </Button>
          );
        }}
      />
      {medal && (
        <Detail
          share={(m) => share(m)}
          medal={medal}
          family={byFamily.get(medal.family)!}
          select={open}
          close={() => select(undefined)}
          pins={pins.map((p) => p.title)}
          pin={(pins) => save({ ...profile, pins })}
          birthday={profile?.birthday}
          change={(birthday) => save({ pins: profile?.pins ?? [], birthday })}
          editable={!!profile}
        />
      )}
      {sharing && (sharing !== "cabinet" || pins.length > 0) && (
        <ShareCard
          medals={sharing === "cabinet" ? pins : [sharing]}
          stats={sharing === "cabinet" ? value : undefined}
          close={() => share(undefined)}
        />
      )}
    </Screen>
  );
}

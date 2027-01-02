import { earnedOn } from "../achievements/ledger";
import { useCabinet } from "../achievements/useCabinet";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { Screen } from "../ui/Screen";
import { importSummary } from "../imports/importFiles";
import { RunResult } from "../imports/RunResult";
import {
  announcedRuns,
  hasSkippedFiles,
  importedRuns,
  type ImportResult,
} from "../imports/results";
import { identity } from "../engine/recording";
import { useLibrary, useResults } from "../library/session";
import { confirm } from "../ui/haptics";
import { Action, Button, Loading, Row, T, useTheme } from "../ui/theme";

export default function Results() {
  const c = useTheme();
  // Set when a notification opens this screen, perhaps before runs have loaded.
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { groups, runs, busy } = useLibrary();
  const { value } = useCabinet();
  const { outcomes, report } = useResults();
  // Replay clears clean receipts. Keep this batch for Back.
  const [batch] = useState(() => (id ? announcedRuns(id) : outcomes));
  const pages = useMemo(
    () => importedRuns(groups, batch, runs),
    [groups, batch, runs],
  );
  const list = useRef<FlatList<ImportResult>>(null);
  const [{ width, height }, measure] = useState({ width: 0, height: 0 });
  const [index, select] = useState(0);
  const saved = pages.length > 0;
  useEffect(() => {
    if (saved) confirm();
  }, [saved]);
  if (!saved) return id && busy ? <Loading /> : <Redirect href="/" />;
  const current = Math.min(index, pages.length - 1);
  const earned =
    value?.medals.filter((m) =>
      earnedOn(m, (run) => run === pages[current].run),
    ) ?? [];
  const mixed = hasSkippedFiles(batch);
  const done = () => {
    if (!mixed && outcomes === batch) report([]);
    router.dismissTo("/");
  };
  function arrow(direction: 1 | -1) {
    const target = current + direction;
    const Icon = direction === 1 ? ChevronRight : ChevronLeft;
    return (
      <Button
        label={direction === 1 ? "Next run" : "Previous run"}
        disabled={!pages[target]}
        press={() => list.current?.scrollToIndex({ index: target })}
      >
        <Icon color={c.ink} size={21} />
      </Button>
    );
  }
  return (
    <Screen>
      <View
        style={{ flex: 1, width: "100%", maxWidth: 500, alignSelf: "center" }}
      >
        <Row style={{ paddingHorizontal: 12, paddingVertical: 4 }}>
          {pages.length > 1 ? (
            <Row style={{ flexShrink: 1 }}>
              {arrow(-1)}
              <T weight="semi" style={{ flexShrink: 1, textAlign: "center" }}>
                Run {current + 1} of {pages.length}
              </T>
              {arrow(1)}
            </Row>
          ) : (
            <Row style={{ gap: 7, paddingLeft: 8 }}>
              <CheckCircle2 size={18} color={c.you} />
              <T weight="semi">
                {pages[0].updated ? "Changes saved" : "Run saved"}
              </T>
            </Row>
          )}
          <Action label="Done" kind="plain" press={done} />
        </Row>
        {earned.length > 0 && (
          <Button
            label="View achievements"
            press={() =>
              router.push({
                pathname: "/achievements",
                params: { id: identity(pages[current].run) },
              })
            }
          >
            <T color={c.you} weight="bold">
              {earned.length === 1
                ? earned[0].title
                : earned.length + " medals earned"}{" "}
              · View
            </T>
          </Button>
        )}
        {mixed && outcomes === batch && (
          <Button label="View import report" press={done}>
            <T color={c.warning} style={{ textAlign: "center" }}>
              {importSummary(batch)} · Details
            </T>
          </Button>
        )}
        <View
          style={{ flex: 1 }}
          onLayout={(e) => measure(e.nativeEvent.layout)}
        >
          {width > 0 && height > 0 && (
            <FlatList
              key={width}
              ref={list}
              data={pages}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(page) => identity(page.run)}
              initialNumToRender={1}
              windowSize={3}
              maxToRenderPerBatch={2}
              initialScrollIndex={current}
              getItemLayout={(_, i) => ({
                length: width,
                offset: i * width,
                index: i,
              })}
              onScroll={(e) =>
                select(
                  Math.max(
                    0,
                    Math.round(e.nativeEvent.contentOffset.x / width),
                  ),
                )
              }
              scrollEventThrottle={32}
              renderItem={({ item, index }) => (
                <View
                  accessibilityElementsHidden={index !== current}
                  importantForAccessibility={
                    index === current ? "auto" : "no-hide-descendants"
                  }
                  style={{ width, height }}
                >
                  <RunResult page={item} width={width} />
                </View>
              )}
            />
          )}
        </View>
      </View>
    </Screen>
  );
}

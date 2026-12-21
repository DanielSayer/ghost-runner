import { router } from "expo-router";
import { isRunningInExpoGo } from "expo";
import { importComparison } from "../catalog";
import { importSummary } from "../importFiles";
import { useState } from "react";
import type { Run } from "../race";
import {
  View,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ghost, X, Upload } from "lucide-react-native";
import { Loading, T, Row, Button, useTheme } from "../theme";
import { Terrain } from "../Course";
import Svg from "react-native-svg";
import { Activities } from "../Activities";
import { useSession, SaveWarning } from "../session";
export default function Runs() {
  const c = useTheme();
  const [details, showDetails] = useState(false);
  const [swiped, swipe] = useState<Run>();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 300;
  const {
    runs,
    groups,
    importProgress,
    openCourse,
    busy,
    failed,
    message,
    outcomes,
    report,
    start,
    update,
    retry,
  } = useSession();
  const comparison = importComparison(groups, outcomes);
  if (busy && !runs.length) return <Loading />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        onScrollBeginDrag={() => swipe(undefined)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          paddingHorizontal: width < 360 ? 12 : 16,
          paddingBottom: 24,
        }}
      >
        {!runs.length && (
          <Row
            style={{
              justifyContent: "flex-start",
              gap: 7,
              paddingTop: 12,
              paddingBottom: 17,
            }}
          >
            <Ghost size={21} strokeWidth={2.5} color={c.you} />
            <T display size={21} style={{ letterSpacing: 0.6 }}>
              GHOST RUNNER
            </T>
          </Row>
        )}
        <SaveWarning />
        {failed ? (
          <View style={{ gap: 16 }}>
            <T>
              Couldn’t load your runs. Your saved library hasn’t been changed.
            </T>
            <Button label="Retry" press={retry}>
              <T color={c.you}>Retry</T>
            </Button>
          </View>
        ) : (
          <>
            {!runs.length ? (
              <View style={{ marginTop: 36, marginBottom: 16 }}>
                <View
                  style={{
                    borderRadius: c.radius,
                    aspectRatio: 360 / 205,
                    overflow: "hidden",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Svg
                    style={{ position: "absolute" }}
                    width="100%"
                    height="100%"
                    viewBox="0 0 360 205"
                  >
                    <Terrain />
                  </Svg>
                  <View
                    style={{
                      transform: [{ rotate: "12deg" }, { translateX: 22 }],
                    }}
                  >
                    <Ghost
                      color={c.ghost}
                      fill={c.panel}
                      size={76}
                      strokeWidth={1.6}
                    />
                  </View>
                  <View
                    style={{
                      position: "absolute",
                      transform: [
                        { translateX: -20 },
                        { translateY: 8 },
                        { rotate: "-12deg" },
                      ],
                    }}
                  >
                    <Ghost
                      color={c.you}
                      fill={c.bg}
                      size={88}
                      strokeWidth={1.6}
                    />
                  </View>
                </View>
                <T
                  display
                  size={width < 360 ? 34 : 44}
                  style={{ marginTop: 24 }}
                >
                  Race your past self
                </T>
                <T
                  size={16}
                  color={c.sub}
                  style={{ lineHeight: 24, marginTop: 10 }}
                >
                  Bring two runs of the same route from your watch app to see
                  where you gained time. Start with just your phone.
                </T>
              </View>
            ) : (
              <Row
                style={{
                  marginTop: compact && isRunningInExpoGo() ? 60 : 8,
                  marginBottom: 12,
                  gap: 8,
                  flexWrap: "wrap",
                  marginRight: !compact && isRunningInExpoGo() ? 52 : 0,
                }}
              >
                <Row style={{ gap: 8 }}>
                  <Ghost size={24} color={c.you} />
                  <T display size={width / fontScale < 360 ? 28 : 36}>
                    Your runs
                  </T>
                </Row>
                <Button
                  label="Import runs"
                  press={() => router.push("/import")}
                  style={{
                    backgroundColor: c.panel,
                    borderRadius: 14,
                    paddingHorizontal: 14,
                  }}
                >
                  {busy ? (
                    <ActivityIndicator color={c.you} />
                  ) : (
                    <Row style={{ gap: 7 }}>
                      <Upload size={17} color={c.you} />
                      <T color={c.you}>Import</T>
                    </Row>
                  )}
                </Button>
              </Row>
            )}
            {!runs.length ? (
              <Button
                label="Import runs"
                press={() => router.push("/import")}
                style={{
                  backgroundColor: c.you,
                  borderRadius: 16,
                  minHeight: 54,
                  marginVertical: 10,
                }}
              >
                <Row style={{ gap: 8 }}>
                  <Upload size={18} color={c.onAccent} />
                  <T color={c.onAccent}>Import runs</T>
                </Row>
              </Button>
            ) : (
              <T color={c.sub} style={{ lineHeight: 21 }}>
                Tap a run to choose your ghost.
              </T>
            )}
            {!runs.length && (
              <Button
                label="How do I get runs off my watch?"
                press={() => router.push("/import")}
              >
                <T color={c.you}>How do I get runs off my watch?</T>
              </Button>
            )}
            {!!importProgress && <T color={c.you}>{importProgress}</T>}
            {!runs.length && (
              <T
                color={c.sub}
                size={12}
                style={{ textAlign: "center", marginTop: 6 }}
              >
                Your recordings stay on this device.
              </T>
            )}
            {!!message && (
              <T style={{ paddingVertical: 10 }} color={c.warning}>
                {message}
              </T>
            )}
            {!!outcomes.length && (
              <View
                style={{
                  gap: 10,
                  marginVertical: 12,
                  backgroundColor: c.panel,
                  padding: 14,
                  borderRadius: c.radius,
                }}
              >
                <Row>
                  <T style={{ flex: 1 }}>{importSummary(outcomes)}</T>
                  <Button
                    label="Dismiss import results"
                    press={() => report([])}
                  >
                    <X size={18} color={c.sub} />
                  </Button>
                </Row>
                {(details ? outcomes : outcomes.filter((o) => o.error)).map(
                  (o, i) => (
                    <View key={i}>
                      <Row style={{ gap: 10 }}>
                        <T style={{ flex: 1 }}>{o.name}</T>
                        <T
                          color={
                            o.error
                              ? c.warning
                              : o.status === "Already saved"
                                ? c.sub
                                : c.you
                          }
                        >
                          {o.status}
                        </T>
                      </Row>
                      {o.error && (
                        <T color={c.warning} size={13}>
                          {o.error}
                        </T>
                      )}
                    </View>
                  ),
                )}
                <Button
                  label={details ? "Hide details" : "Show all import results"}
                  press={() => showDetails(!details)}
                >
                  <T color={c.you}>
                    {details ? "Hide details" : `Show all (${outcomes.length})`}
                  </T>
                </Button>
                {comparison ? (
                  <Button
                    label="Choose a comparison"
                    press={() => openCourse(comparison.id)}
                  >
                    <T color={c.you}>Choose a comparison</T>
                  </Button>
                ) : (
                  <T color={c.sub}>
                    Import another run of the same route to choose your ghost.
                  </T>
                )}
              </View>
            )}
            <Activities
              swiped={swiped}
              swipe={swipe}
              runs={runs}
              start={start}
              remove={update}
              busy={busy}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

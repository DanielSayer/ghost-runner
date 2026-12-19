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
  const [swiped, swipe] = useState<Run>();
  const { width } = useWindowDimensions();
  const {
    runs,
    busy,
    failed,
    message,
    outcomes,
    report,
    start,
    update,
    retry,
  } = useSession();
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
                  Import two runs from the same course to replay them together
                  and see where you gained time.
                </T>
              </View>
            ) : (
              <Row style={{ marginTop: 8, marginBottom: 16 }}>
                <T display size={38}>
                  Your runs
                </T>
                <Button
                  label="Import GPX or FIT"
                  press={() => void update()}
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
                label="Import GPX or FIT"
                press={() => void update()}
                style={{
                  backgroundColor: c.you,
                  borderRadius: 16,
                  minHeight: 54,
                  marginVertical: 10,
                }}
              >
                <Row style={{ gap: 8 }}>
                  <Upload size={18} color={c.onAccent} />
                  <T color={c.onAccent}>Import GPX or FIT</T>
                </Row>
              </Button>
            ) : (
              <T color={c.sub} style={{ lineHeight: 21 }}>
                Tap a run to choose your ghost.
              </T>
            )}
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
                  <T>Import results</T>
                  <Button
                    label="Dismiss import results"
                    press={() => report([])}
                  >
                    <X size={18} color={c.sub} />
                  </Button>
                </Row>
                {outcomes.map((o, i) => (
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
                ))}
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

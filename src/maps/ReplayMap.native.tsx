import { useAppearance } from "../ui/Appearance";
import { streets, mapAvailable } from "../settings/preferences";
import { useMemo, useState } from "react";
import { Modal, View, StyleSheet, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNetInfo } from "@react-native-community/netinfo";
import { Maximize2, Minimize2, Scan, Focus } from "lucide-react-native";
import { Course } from "./Course";
import { Button, T, Row, useTheme } from "../ui/theme";
import type { MapProps } from "./mapProps";
import { Geographic, type Mode } from "./Geographic.native";
export function ReplayMap({ children, ...positions }: MapProps) {
  const c = useTheme();
  const { prefs } = useAppearance();
  const allowed = streets(prefs);
  const { width, fontScale, height } = useWindowDimensions();
  const compact = width < 385 || fontScale > 1.15;
  const [full, expand] = useState(false),
    [mode, change] = useState<Mode>(
      positions.section
        ? "section"
        : positions.runners
          ? prefs.camera
          : "overview",
    );
  const [previousSection, rememberSection] = useState(positions.section);
  if (previousSection !== positions.section) {
    rememberSection(positions.section);
    if (positions.section) change("section");
    else change((prev) => (prev === "section" ? "overview" : prev));
  }
  const [failed, fail] = useState(false);
  const network = useNetInfo(),
    offline =
      network.isConnected === false || network.isInternetReachable === false;
  const visible = mapAvailable(prefs, network, failed);
  const unavailable = useMemo(() => () => fail(true), []);
  if (!visible && full) expand(false);
  const preview = !positions.runners && !full;
  const previewHeight = Math.max(240, Math.min(420, height * 0.39));
  const body = (
    <>
      {visible && !preview && (
        <Row
          style={{
            paddingHorizontal: 10,
            backgroundColor: c.panel,
            minHeight: 54,
          }}
        >
          <Row style={{ gap: 6 }}>
            <Button
              label="Whole course"
              press={() => change("overview")}
              style={{ paddingHorizontal: 10, height: 48 }}
            >
              <Row style={{ gap: 6 }}>
                <Scan size={20} color={mode === "overview" ? c.you : c.sub} />
                {!compact && (
                  <T
                    weight="semi"
                    size={13}
                    color={mode === "overview" ? c.you : c.sub}
                  >
                    Whole course
                  </T>
                )}
              </Row>
            </Button>
            {positions.runners && (
              <Button
                label="Follow runners"
                press={() => change("follow")}
                style={{ paddingHorizontal: 10, height: 48 }}
              >
                <Row style={{ gap: 6 }}>
                  <Focus size={20} color={mode === "follow" ? c.you : c.sub} />
                  {!compact && (
                    <T
                      weight="semi"
                      size={13}
                      color={mode === "follow" ? c.you : c.sub}
                    >
                      Follow
                    </T>
                  )}
                </Row>
              </Button>
            )}
          </Row>
          <Button
            label={full ? "Exit full screen" : "Full screen"}
            press={() => {
              if (mode === "manual") change("overview");
              expand(!full);
            }}
            style={{ width: 48, height: 48 }}
          >
            {full ? (
              <Minimize2 size={19} color={c.ink} />
            ) : (
              <Maximize2 size={19} color={c.ink} />
            )}
          </Button>
        </Row>
      )}
      {visible ? (
        <View
          style={
            full
              ? { flex: 1 }
              : !positions.runners
                ? { height: previewHeight }
                : { height: Math.min(320, Math.max(208, height * 0.32)) }
          }
        >
          <View style={{ flex: 1 }}>
            <Geographic
              {...positions}
              interactive={!preview}
              mode={mode}
              manual={() => change("manual")}
              failed={unavailable}
            />
          </View>
          {preview && (
            <Button
              label="Open full screen map"
              press={() => expand(true)}
              style={{
                ...StyleSheet.absoluteFill,
                bottom: 22,
                justifyContent: "flex-start",
                alignItems: "flex-end",
                padding: 12,
              }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: c.panel,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Maximize2 size={19} color={c.ink} />
              </View>
            </Button>
          )}
        </View>
      ) : (
        <>
          <View style={{ aspectRatio: 360 / 232, width: "100%" }}>
            <Course {...positions} />
          </View>
          <Row style={{ paddingHorizontal: 16, minHeight: 44 }}>
            <T size={12} color={c.sub} style={{ flex: 1 }}>
              {!allowed
                ? "Route view"
                : offline
                  ? "Showing route offline"
                  : "Map unavailable"}
            </T>
            {allowed && !offline && (
              <Button label="Retry map" press={() => fail(false)}>
                <T weight="semi" color={c.you}>
                  Retry map
                </T>
              </Button>
            )}
          </Row>
        </>
      )}
      {children}
    </>
  );
  if (!full || !visible) return body;
  return (
    <>
      {!positions.runners && <View style={{ height: previewHeight }} />}
      <Modal visible animationType="fade" onRequestClose={() => expand(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.panel }}>
          {body}
        </SafeAreaView>
      </Modal>
    </>
  );
}

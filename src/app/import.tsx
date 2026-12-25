import { isRunningInExpoGo } from "expo";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { useState } from "react";
import { router } from "expo-router";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderOpen,
} from "lucide-react-native";
import { View, ScrollView, Linking, Platform, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action, Card, T, useTheme } from "../ui/theme";
import { useImport, useLibrary } from "../library/session";
import { ProviderImport } from "../imports/ProviderImport";
import { corosProvider } from "../imports/coros/corosAuth";

export default function ImportRuns() {
  const layout = useScreenLayout();
  const c = useTheme();
  const { busy, failed } = useLibrary();
  const { importRuns, importProgress } = useImport();
  const [help, setHelp] = useState<"watch" | "history">();
  const [provider] = useState(corosProvider);
  const installed = Platform.OS !== "web" && !isRunningInExpoGo();
  const save =
    Platform.OS === "ios"
      ? "Save to Files"
      : Platform.OS === "android"
        ? "Save to Downloads using a file app"
        : "Save the file";
  const topics = [
    {
      id: "watch",
      title: "How to export a run from COROS",
      steps: [
        "In COROS, open Activities and tap your run.",
        "Tap \u22ef then Export Data and choose .FIT.",
        ...(installed
          ? ["Share to Ghost Runner, or follow the steps below."]
          : []),
        save + ", then tap Choose files above.",
      ],
      url: "https://support.coros.com/hc/en-us/articles/4408620041620-Manually-Import-Export-an-Activity-to-3rd-Party-Sites",
    },
    {
      id: "history",
      title: "Import COROS history",
      steps: [
        "On a computer, open Activity List in COROS Training Hub.",
        "Select Export Data, choose FIT and enter your email.",
        "Save the emailed files or ZIP, then tap Choose files above.",
      ],
      url: "https://support.coros.com/hc/en-us/articles/33125636125204-Bulk-Export-Historical-Activity-Data",
    },
  ] as const;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ ...layout, gap: 18 }}>
        <ScreenHeader title="Import runs" />
        {installed && <ProviderImport provider={provider} />}
        <View style={{ gap: 10 }}>
          <Action
            kind={installed ? "secondary" : "primary"}
            label="Choose files"
            text={busy ? importProgress || "Importing…" : "Choose files"}
            icon={FolderOpen}
            press={() => {
              if (!busy && !failed)
                void importRuns().then((result) => {
                  if (result.status !== "cancelled" && result.status !== "busy")
                    router.dismissTo("/");
                });
            }}
            style={{ minHeight: 52 }}
          />
          <T color={c.sub} size={13} style={{ textAlign: "center" }}>
            FIT, GPX or ZIP
          </T>
        </View>
        <Card style={{ paddingVertical: 4 }}>
          {topics.map(({ id, title, steps, url }, i) => {
            const expanded = help === id;
            const Chevron = expanded ? ChevronUp : ChevronDown;
            return (
              <View
                key={id}
                style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setHelp(expanded ? undefined : id)}
                  style={{
                    minHeight: 58,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <T weight="semi" size={15} style={{ flex: 1 }}>
                    {title}
                  </T>
                  <Chevron size={20} color={c.sub} />
                </Pressable>
                {expanded && (
                  <View style={{ gap: 10, paddingBottom: 12 }}>
                    {steps.map((step, index) => (
                      <View key={step} style={{ flexDirection: "row", gap: 8 }}>
                        <T
                          weight="bold"
                          color={c.you}
                          style={{ width: 20, lineHeight: 21 }}
                        >
                          {index + 1}
                        </T>
                        <T color={c.sub} style={{ flex: 1, lineHeight: 21 }}>
                          {step}
                        </T>
                      </View>
                    ))}
                    <Action
                      kind="secondary"
                      label="Official COROS guide"
                      text="COROS guide"
                      icon={ExternalLink}
                      style={{ alignSelf: "flex-start" }}
                      press={() => void Linking.openURL(url).catch(() => {})}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

import { useState } from "react";
import { router } from "expo-router";
import { isRunningInExpoGo } from "expo";
import { ChevronDown, ChevronUp, FolderOpen } from "lucide-react-native";
import { View, ScrollView, Linking, Platform, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, T, useTheme } from "../theme";
import { useSession } from "../session";
import { ProviderImport } from "../ProviderImport";
import { corosProvider } from "../corosAuth";

export default function ImportRuns() {
  const c = useTheme();
  const { update, busy, failed, importProgress } = useSession();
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
      <ScrollView
        contentContainerStyle={{
          padding: 20,
          gap: 18,
          maxWidth: 540,
          width: "100%",
          alignSelf: "center",
          paddingBottom: 40,
        }}
      >
        <Button
          style={{ alignSelf: "flex-start" }}
          label="Back to your runs"
          press={() => router.dismissTo("/")}
        >
          <T color={c.you}>← Your runs</T>
        </Button>
        <T display size={38}>
          Import runs
        </T>
        {installed && <ProviderImport provider={provider} />}
        <View style={{ gap: 10 }}>
          <Button
            label="Choose files"
            press={() => {
              if (!busy && !failed)
                void update().then(() => router.dismissTo("/"));
            }}
            style={{
              backgroundColor: installed ? c.panel : c.you,
              borderRadius: c.radius,
              minHeight: 54,
              flexDirection: "row",
              gap: 10,
            }}
          >
            <FolderOpen size={20} color={installed ? c.you : c.onAccent} />
            <T color={installed ? c.you : c.onAccent}>
              {busy ? importProgress || "Importing…" : "Choose files"}
            </T>
          </Button>
          <T color={c.sub} size={13} style={{ textAlign: "center" }}>
            FIT, GPX or ZIP
          </T>
        </View>
        <View style={{ marginTop: 10 }}>
          {topics.map(({ id, title, steps, url }) => {
            const expanded = help === id;
            const Chevron = expanded ? ChevronUp : ChevronDown;
            return (
              <View key={id} style={{ borderTopWidth: 1, borderColor: c.line }}>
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
                  <T style={{ flex: 1 }}>{title}</T>
                  <Chevron size={20} color={c.sub} />
                </Pressable>
                {expanded && (
                  <View style={{ gap: 10, paddingBottom: 12 }}>
                    {steps.map((step, index) => (
                      <View
                        key={step}
                        style={{ flexDirection: "row", gap: 12 }}
                      >
                        <T color={c.you}>{index + 1}</T>
                        <T color={c.sub} style={{ flex: 1, lineHeight: 21 }}>
                          {step}
                        </T>
                      </View>
                    ))}
                    <Button
                      label="Official COROS guide"
                      style={{ alignSelf: "flex-start" }}
                      press={() => void Linking.openURL(url).catch(() => {})}
                    >
                      <T color={c.you}>COROS guide &#8599;</T>
                    </Button>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

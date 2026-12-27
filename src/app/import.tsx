import { installed } from "../installed";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { useState } from "react";
import { router } from "expo-router";
import { ExternalLink, FolderOpen } from "lucide-react-native";
import { View, ScrollView, Linking, Platform, Pressable } from "react-native";
import { Screen } from "../ui/Screen";
import { Disclosure, Reveal } from "../ui/motion";
import { Action, Card, T, useTheme } from "../ui/theme";
import { useImport, useLibrary } from "../library/session";
import { shouldDismissImport } from "../imports/results";
import { ProviderImport } from "../imports/ProviderImport";
import { corosProvider } from "../imports/coros/corosAuth";

export default function ImportRuns() {
  const layout = useScreenLayout();
  const c = useTheme();
  const { busy, failed, retry } = useLibrary();
  const { importRuns, importProgress } = useImport();
  const [help, setHelp] = useState<"watch" | "history">();
  const [guideError, setGuideError] = useState<string>();
  const [provider] = useState(corosProvider);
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
    <Screen>
      <ScrollView contentContainerStyle={{ ...layout, gap: 18 }}>
        <ScreenHeader title="Import runs" />
        {failed && (
          <Card style={{ gap: 10 }}>
            <T>Could not load runs. Your saved library is unchanged.</T>
            <Action label="Retry" press={retry} disabled={busy} />
          </Card>
        )}
        {installed && <ProviderImport provider={provider} />}
        <View style={{ gap: 10 }}>
          <Action
            kind={installed ? "secondary" : "primary"}
            label="Choose files"
            text={busy ? importProgress || "Importing…" : "Choose files"}
            icon={FolderOpen}
            disabled={busy || failed}
            press={() => {
              void importRuns().then((result) => {
                if (shouldDismissImport(result.status)) router.dismissTo("/");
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
                  <Disclosure open={expanded} size={20} color={c.sub} />
                </Pressable>
                {expanded && (
                  <Reveal style={{ gap: 10, paddingBottom: 12 }}>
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
                      press={() => {
                        setGuideError(undefined);
                        void Linking.openURL(url).catch(() =>
                          setGuideError(id),
                        );
                      }}
                    />
                    {guideError === id && (
                      <T color={c.warning}>
                        Couldn’t open the COROS guide. Try again.
                      </T>
                    )}
                  </Reveal>
                )}
              </View>
            );
          })}
        </Card>
      </ScrollView>
    </Screen>
  );
}

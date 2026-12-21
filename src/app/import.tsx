import { useState } from "react";
import { router } from "expo-router";
import { isRunningInExpoGo } from "expo";
import { View, ScrollView, Linking, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, T, useTheme } from "../theme";
import { useSession } from "../session";
import { ProviderImport } from "../ProviderImport";
import { corosProvider } from "../corosAuth";

export default function ImportRuns() {
  const c = useTheme();
  const { update, busy, failed, importProgress } = useSession();
  const [history, showHistory] = useState(false);
  const [provider] = useState(corosProvider);
  const [guide, showGuide] = useState(false);
  const installed = Platform.OS !== "web" && !isRunningInExpoGo();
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
        <Button label="Back to your runs" press={() => router.dismissTo("/")}>
          <T color={c.you}>← Your runs</T>
        </Button>
        <T display size={38}>
          Import runs
        </T>
        {installed ? (
          <ProviderImport provider={provider} />
        ) : (
          <View style={{ gap: 8 }}>
            <T size={19}>Connect COROS</T>
            <T color={c.sub} style={{ lineHeight: 21 }}>
              Account sign-in needs the installed Ghost Runner app. Here you can
              import saved runs from your watch.
            </T>
          </View>
        )}
        <View
          style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }}
        >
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
            }}
          >
            <T color={installed ? c.you : c.onAccent}>
              {busy ? importProgress || "Importing…" : "Choose files"}
            </T>
          </Button>
        </View>
        <T color={c.sub} size={13}>
          FIT, GPX or ZIP · Select several files together. Saved duplicates are
          skipped. Recordings stay on this device.
        </T>
        <Button
          label="How to export a run from COROS"
          press={() => showGuide(!guide)}
        >
          <T color={c.you}>
            How to export a run from COROS {guide ? "−" : "+"}
          </T>
        </Button>
        {guide && (
          <>
            <View
              style={{
                backgroundColor: c.panel,
                borderRadius: c.radius,
                padding: 18,
                gap: 14,
              }}
            >
              <T display size={26}>
                From the COROS app
              </T>
              <T>
                1. Let your watch sync, then open Activities and tap your run.
              </T>
              <T>2. Tap ⋯ at the top right → Export Data → .FIT.</T>
              <T color={c.sub}>
                FIT is your watch’s activity recording, including GPS and
                timing. Choose the activity data, rather than a picture of the
                run.
              </T>
              {installed && (
                <T>
                  3. Choose Ghost Runner in Share / Open in, if offered. Your
                  run is imported here.
                </T>
              )}
              <T>
                {installed ? "If Ghost Runner is not listed: " : "3. "}Save the
                file to your phone. On iPhone, choose Save to Files. On Android,
                use a Save option or save through a file app, then download it
                to Downloads.
              </T>
              <T>
                {installed ? "Then " : "4. Come back here and "}tap Choose files
                above. Find the saved file in Files, Browse or Downloads.
              </T>
              <Button
                label="Read official COROS export instructions"
                press={() => {
                  void Linking.openURL(
                    "https://support.coros.com/hc/en-us/articles/4408620041620-Manually-Import-Export-an-Activity-to-3rd-Party-Sites",
                  ).catch(() => {});
                }}
              >
                <T color={c.you}>Official COROS instructions ↗</T>
              </Button>
            </View>
            {!installed && Platform.OS !== "web" && (
              <T color={c.sub}>
                In Expo Go, use saved files and the picker above. Direct sharing
                to Ghost Runner needs its own installed development or release
                build.
              </T>
            )}
          </>
        )}
        <T>
          Next: import another run of the same route. Tap a run in Your runs,
          choose a ghost, then start the replay.
        </T>
        <T color={c.sub}>
          Other watch apps: export the original FIT or a GPX activity with GPS
          and timestamps. Share it here when offered, or save it and choose it
          above. Route-only GPX files cannot be replayed.
        </T>
        <Button
          label="Import older activities"
          press={() => showHistory(!history)}
        >
          <T color={c.you}>
            {history ? "Hide" : "Import"} older activities {history ? "−" : "+"}
          </T>
        </Button>
        {history && (
          <View style={{ gap: 12 }}>
            <T>
              COROS whole-history export currently needs a computer: Training
              Hub → Activity List → Export Data → FIT. COROS emails the export.
              Open that email on your phone and save the files or ZIP, then
              choose them here. You can still export individual runs on your
              phone.
            </T>
            <T color={c.sub}>
              ZIP limits: 32 MB archive, 8 MB per activity, 200 files and 64 MB
              expanded per import. Split larger exports. Nested ZIPs and
              password-protected archives are not opened. Good activities are
              kept if others fail.
            </T>
            <Button
              label="Read official COROS history export instructions"
              press={() => {
                void Linking.openURL(
                  "https://support.coros.com/hc/en-us/articles/33125636125204-Bulk-Export-Historical-Activity-Data",
                ).catch(() => {});
              }}
            >
              <T color={c.you}>COROS history export help ↗</T>
            </Button>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

import { useState } from "react";
import {
  Modal,
  View,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Trash2, X } from "lucide-react-native";
import { clock } from "../engine/clock";
import type { Run } from "../engine/recording";
import { date, runLabel } from "./runLabel";
import { identity } from "../engine/recording";
import { useLibrary, useSessionSegments } from "./session";
import { Action, Button, IconButton, Row, T, useTheme } from "../ui/theme";

export function ManageRun({
  run,
  deleting = false,
  close,
}: {
  run: Run;
  deleting?: boolean;
  close: () => void;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets();
  const { busy, editRun } = useLibrary();
  const segments = useSessionSegments();
  const anchored = segments.saved?.filter((s) => s.sourceId === identity(run));
  const [confirm, ask] = useState(deleting);
  const [name, setName] = useState(runLabel(run));
  const [error, setError] = useState("");
  const cancel = () => {
    if (!busy) close();
  };
  const title = runLabel(run);
  const canSave = name.trim().length > 0 && name.trim() !== title && !busy;
  async function save() {
    if (busy || (!confirm && !canSave)) return;
    setError("");
    const saved = await editRun(
      confirm ? { action: "delete", run } : { action: "rename", run, name },
    );
    if (saved) close();
    else setError("Couldn’t save changes. Close and try again.");
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={cancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          justifyContent: "flex-end",
          alignItems: "center",
          paddingTop: insets.top + 12,
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          accessibilityRole="button"
          style={{
            ...StyleSheet.absoluteFill,
            backgroundColor: c.bg,
            opacity: 0.72,
          }}
          onPress={cancel}
        />
        <View
          style={{
            width: "100%",
            maxWidth: 540,
            maxHeight: "100%",
            backgroundColor: c.panel,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: 20,
              paddingBottom: insets.bottom + 16,
              gap: 14,
            }}
          >
            <Row>
              <T display size={24} style={{ flexShrink: 1 }}>
                {confirm ? "Delete run?" : "Manage run"}
              </T>
              <IconButton bare label="Close" icon={X} press={cancel} />
            </Row>
            {confirm ? (
              <>
                <T>
                  {title}
                  {title !== date(run) ? ", " + date(run) : ""},{" "}
                  {clock(run.duration)}
                </T>
                <T color={c.sub}>
                  This removes the saved run from this device. The original file
                  stays intact.
                </T>
                {!!anchored?.length && (
                  <T color={c.warning}>
                    {anchored.map((s) => s.name).join(", ")} will be unavailable
                    until you re-import this run. The saved boundaries depend on
                    this recording.
                  </T>
                )}
                {!segments.saved && (
                  <T color={c.warning}>
                    Any segments marked on this run will need the original
                    recording to work again.
                  </T>
                )}
                <Action
                  kind="danger"
                  label="Delete run"
                  text={busy ? "Deleting…" : "Delete run"}
                  disabled={busy}
                  press={save}
                />
                <Action label="Cancel" press={cancel} />
              </>
            ) : (
              <>
                <T color={c.sub}>Run name</T>
                <TextInput
                  keyboardAppearance={c.dark ? "dark" : "light"}
                  selectionColor={c.you}
                  accessibilityLabel="Run name"
                  value={name}
                  editable={!busy}
                  onChangeText={setName}
                  maxLength={60}
                  selectTextOnFocus
                  returnKeyType="done"
                  onSubmitEditing={save}
                  style={{
                    backgroundColor: c.bg,
                    color: c.ink,
                    borderRadius: 14,
                    fontFamily: c.body,
                    fontSize: 16,
                    padding: 14,
                  }}
                />
                <Action
                  kind="primary"
                  label="Save name"
                  text={busy ? "Saving…" : "Save name"}
                  disabled={!canSave}
                  press={save}
                />
                <Button
                  label="Delete run"
                  press={() => {
                    if (!busy) {
                      Keyboard.dismiss();
                      setError("");
                      ask(true);
                    }
                  }}
                >
                  <Row style={{ gap: 8 }}>
                    <Trash2 size={17} color={c.destructive} />
                    <T weight="semi" color={c.destructive}>
                      Delete run
                    </T>
                  </Row>
                </Button>
              </>
            )}
            {!!error && <T color={c.warning}>{error}</T>}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

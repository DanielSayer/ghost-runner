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
import { clock, type Run } from "../engine/race";
import { date, runLabel } from "./runLabel";
import { useSession } from "./session";
import { Button, Row, T, useTheme } from "../ui/theme";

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
  const { busy, update } = useSession();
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
    const saved = await update(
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
              <T display size={30} style={{ flexShrink: 1 }}>
                {confirm ? "Delete run?" : "Manage run"}
              </T>
              <Button label="Close" style={{ marginRight: -10 }} press={cancel}>
                <X color={c.sub} size={21} />
              </Button>
            </Row>
            {confirm ? (
              <>
                <T>
                  {title}
                  {title !== date(run) ? " · " + date(run) : ""} ·{" "}
                  {clock(run.duration)}
                </T>
                <T color={c.sub}>
                  This removes the saved run from this device. The original file
                  stays intact.
                </T>
                <Button
                  label="Delete run"
                  disabled={busy}
                  press={save}
                  style={{
                    backgroundColor: c.destructive,
                    borderRadius: 14,
                    minHeight: 50,
                  }}
                >
                  <T color={c.onAccent}>{busy ? "Deleting…" : "Delete run"}</T>
                </Button>
                <Button label="Cancel" press={cancel}>
                  <T>Cancel</T>
                </Button>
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
                    borderRadius: 12,
                    fontFamily: c.body,
                    fontSize: 16,
                    padding: 14,
                  }}
                />
                <Button
                  label="Save name"
                  disabled={!canSave}
                  press={save}
                  style={{
                    backgroundColor: c.you,
                    borderRadius: 14,
                    minHeight: 50,
                  }}
                >
                  <T color={c.onAccent}>{busy ? "Saving…" : "Save name"}</T>
                </Button>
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
                    <T color={c.destructive}>Delete run</T>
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

import { useCallback, useRef, useState } from "react";
import {
  Keyboard,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NotebookPen, Pencil, X } from "lucide-react-native";
import type { Run } from "../engine/recording";
import { type RunLog, runTypes, sameLog, notesLimit } from "../engine/runLog";
import { Action, Button, IconButton, Row, T, useTheme } from "../ui/theme";
import { Sheet, type Dismiss } from "../ui/Sheet";
import { confirm, tick } from "../ui/haptics";
import { useLibrary } from "./session";
import { date, logLabel } from "./runLabel";
import { clock } from "../engine/clock";

const effortLabels = [
  "Very light",
  "Light",
  "Easy",
  "Steady",
  "Moderate",
  "Challenging",
  "Hard",
  "Very hard",
  "Near maximum",
  "All out",
];

export function RunLogRow({
  run,
  compact = false,
}: {
  run: Run;
  compact?: boolean;
}) {
  const [editing, edit] = useState(false);
  const c = useTheme();
  const { log } = run;
  const title = logLabel(run);
  const note = compact ? undefined : log?.notes;
  return (
    <>
      <Button
        label={
          log
            ? ["Edit run log", title, note].filter(Boolean).join(", ")
            : "Add run type, effort or notes"
        }
        press={() => edit(true)}
        style={{
          flexDirection: "row",
          gap: 12,
          minHeight: compact ? 44 : 56,
          ...(compact
            ? { borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }
            : {
                paddingVertical: 14,
                paddingHorizontal: 16,
                backgroundColor: c.panel,
                borderRadius: c.radius,
              }),
        }}
      >
        <NotebookPen size={19} color={c.you} />
        <View style={{ flex: 1, gap: 4 }}>
          <T weight="semi" size={15}>
            {title || (log ? "Run notes" : "Add run type, effort or notes")}
          </T>
          {!!note && (
            <Text
              numberOfLines={3}
              style={{
                color: c.sub,
                fontFamily: c.body,
                fontSize: 14,
                lineHeight: 20,
              }}
            >
              {note}
            </Text>
          )}
        </View>
        {log && <Pencil size={16} color={c.sub} />}
      </Button>
      {editing && <LogEditor run={run} close={() => edit(false)} />}
    </>
  );
}

function LogEditor({ run, close }: { run: Run; close: () => void }) {
  const c = useTheme();
  const { busy, editRun } = useLibrary();
  const { width, fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [draft, setDraft] = useState<RunLog>(run.log ?? {});
  const [discard, ask] = useState(false);
  const [failed, fail] = useState(false);
  const changed = !sameLog(draft, run.log);
  const canDismiss = useCallback(() => {
    if (discard) {
      ask(false);
      return false;
    }
    if (changed) {
      Keyboard.dismiss();
      ask(true);
    }
    return !changed;
  }, [changed, discard]);
  async function save(dismiss: Dismiss) {
    if (busy || !changed) return;
    Keyboard.dismiss();
    fail(false);
    if (await editRun({ action: "log", run, log: draft })) {
      confirm();
      dismiss();
    } else fail(true);
  }
  const { type, exertion, notes = "" } = draft;
  const narrow = Math.min(width, 540) / fontScale < 390;
  function choice(
    label: string,
    selected: boolean,
    change: RunLog,
    spoken = label,
  ) {
    return (
      <Button
        key={label}
        label={spoken}
        selected={selected}
        disabled={busy}
        press={() => {
          tick();
          setDraft({ ...draft, ...change });
        }}
        style={{
          flex: 1,
          minHeight: 46,
          backgroundColor: selected ? c.you : c.line,
          borderRadius: 14,
          paddingVertical: 6,
        }}
      >
        <T
          weight="bold"
          size={spoken === label ? 14 : 17}
          style={{ textAlign: "center" }}
          color={selected ? c.onAccent : c.ink}
        >
          {label}
        </T>
      </Button>
    );
  }
  const columns = narrow ? 2 : 4;
  return (
    <Sheet
      close={close}
      locked={busy}
      canDismiss={canDismiss}
      header={(dismiss) => (
        <Row>
          <View style={{ flex: 1, gap: 3 }}>
            <T display size={24}>
              {discard ? "Discard changes?" : "Run log"}
            </T>
            <T color={c.sub}>
              {date(run)} · {clock(run.duration)}
            </T>
          </View>
          <IconButton
            label="Close"
            bare
            icon={X}
            press={() => {
              if (!busy && canDismiss()) dismiss();
            }}
          />
        </Row>
      )}
    >
      {(dismiss) =>
        discard ? (
          <View style={{ padding: 20, gap: 10, paddingBottom: bottom + 16 }}>
            <Action
              kind="primary"
              label="Keep editing"
              press={() => ask(false)}
            />
            <Action label="Discard changes" press={() => dismiss()} />
          </View>
        ) : (
          <>
            <ScrollView
              ref={scroll}
              onLayout={() => {
                if (input.current?.isFocused())
                  scroll.current?.scrollToEnd({ animated: false });
              }}
              keyboardShouldPersistTaps="handled"
              style={{ flexShrink: 1 }}
              contentContainerStyle={{
                padding: 20,
                paddingBottom: 6,
                gap: 22,
              }}
            >
              <View style={{ gap: 8 }}>
                <T weight="bold" size={17}>
                  Run type
                </T>
                {Array.from({ length: runTypes.length / columns }, (_, i) => (
                  <Row key={i} style={{ gap: 6 }}>
                    {runTypes.slice(i * columns, (i + 1) * columns).map((t) =>
                      choice(t, type === t, {
                        type: type === t ? undefined : t,
                      }),
                    )}
                  </Row>
                ))}
              </View>
              <View style={{ gap: 8 }}>
                <Row style={{ flexWrap: "wrap", gap: 4 }}>
                  <T weight="bold" size={17}>
                    Perceived effort
                  </T>
                  <T weight="semi" color={exertion ? c.you : c.sub}>
                    {exertion
                      ? `${exertion}/10 · ${effortLabels[exertion - 1]}`
                      : "Very light to all out"}
                  </T>
                </Row>
                {[1, 6].map((start) => (
                  <Row key={start} style={{ gap: 6 }}>
                    {Array.from({ length: 5 }, (_, i) => {
                      const n = start + i;
                      return choice(
                        String(n),
                        exertion === n,
                        { exertion: exertion === n ? undefined : n },
                        `${n} out of 10, ${effortLabels[n - 1]}`,
                      );
                    })}
                  </Row>
                ))}
              </View>
              <View style={{ gap: 8 }}>
                <Row>
                  <T weight="bold" size={17}>
                    Notes
                  </T>
                  {notes.length >= notesLimit - 200 && (
                    <T color={c.sub}>
                      {notes.length}/{notesLimit}
                    </T>
                  )}
                </Row>
                <TextInput
                  ref={input}
                  accessibilityLabel="Run notes"
                  multiline
                  textAlignVertical="top"
                  keyboardAppearance={c.dark ? "dark" : "light"}
                  selectionColor={c.you}
                  placeholder="How did it feel?"
                  placeholderTextColor={c.sub}
                  editable={!busy}
                  value={notes}
                  onChangeText={(notes) => setDraft({ ...draft, notes })}
                  maxLength={notesLimit}
                  style={{
                    minHeight: 94,
                    maxHeight: 180,
                    borderRadius: 14,
                    backgroundColor: c.bg,
                    color: c.ink,
                    fontFamily: c.body,
                    fontSize: 16,
                    padding: 14,
                  }}
                />
              </View>
            </ScrollView>
            <View
              style={{
                paddingHorizontal: 20,
                paddingTop: 14,
                paddingBottom: bottom + 16,
                gap: 8,
              }}
            >
              {failed && (
                <T color={c.warning}>Couldn’t save your log. Try again.</T>
              )}
              <Action
                kind="primary"
                label={changed && sameLog(draft) ? "Clear run log" : "Save log"}
                loading={busy}
                disabled={busy || !changed}
                style={{ opacity: changed ? 1 : 0.5 }}
                press={() => void save(dismiss)}
              />
            </View>
          </>
        )
      }
    </Sheet>
  );
}

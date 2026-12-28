import { useState, type ReactNode } from "react";
import { ScrollView, Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { Sheet } from "../ui/Sheet";
import { IconButton, Row, T, useTheme } from "../ui/theme";
import { confirm } from "../ui/haptics";
import { useLibrary } from "../library/session";
import type { GearEdit } from "./gear";

export function GearSheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: (
    save: (edit: GearEdit, then?: () => void) => void,
    busy: boolean,
    cancel: () => void,
  ) => ReactNode;
}) {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { busy, editGear } = useLibrary();
  const [failed, fail] = useState(false);
  return (
    <Sheet
      locked={busy}
      close={close}
      header={(dismiss) => (
        <Row>
          <T display size={22} style={{ flex: 1 }}>
            {title}
          </T>
          <IconButton
            bare
            label="Close"
            icon={X}
            press={() => {
              if (!busy) dismiss();
            }}
          />
        </Row>
      )}
    >
      {(dismiss) => (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            gap: 16,
            padding: 20,
            paddingBottom: bottom + 20,
          }}
        >
          {children(
            async (edit, then) => {
              if (busy) return;
              Keyboard.dismiss();
              fail(false);
              if (await editGear(edit)) {
                confirm();
                dismiss(then);
              } else fail(true);
            },
            busy,
            () => dismiss(),
          )}
          {failed && (
            <T color={c.warning}>Couldn’t save your changes. Try again.</T>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}

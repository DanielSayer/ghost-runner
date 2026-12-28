import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { TextInput, View, Switch } from "react-native";
import { useLibrary } from "../library/session";
import { useUnits } from "../ui/Appearance";
import { Action, Row, T, useTheme } from "../ui/theme";
import { GearSheet } from "./GearSheet";
import { maxName, maxMetres, type Shoe } from "./gear";

export function ShoeEditor({
  shoe,
  close,
}: {
  shoe?: Shoe;
  close: () => void;
}) {
  const c = useTheme(),
    u = useUnits();
  const { gear } = useLibrary();
  const current = gear.shoes.find((s) => s.isDefault);
  const [name, setName] = useState(shoe?.name ?? "");
  const format = (metres: number) => String(Number(u.number(metres, 3)));
  const [start, setStart] = useState(shoe ? format(shoe.starting) : "0");
  const [target, setTarget] = useState(
    shoe ? format(shoe.limit) : u.unit === "km" ? "600" : "375",
  );
  const [isDefault, choose] = useState(
    shoe?.isDefault ?? !gear.shoes.some((s) => !s.retired),
  );
  function metres(value: string, initial?: number) {
    if (initial !== undefined && value === format(initial)) return initial;
    return /^\d+(?:[.,]\d*)?$/.test(value)
      ? Number(value.replace(",", ".")) * u.scale
      : NaN;
  }
  const starting = metres(start || "0", shoe?.starting);
  const limit = metres(target, shoe?.limit);
  const error = !(starting >= 0 && starting <= maxMetres)
    ? "Enter a starting distance of zero or more."
    : !(limit >= 1 && limit <= maxMetres)
      ? "Enter a positive distance limit."
      : "";
  function field(
    label: string,
    value: string,
    change: (s: string) => void,
    placeholder?: string,
  ) {
    return (
      <View style={{ gap: 7 }}>
        <T weight="semi" size={15}>
          {label}
        </T>
        <TextInput
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor={c.sub}
          keyboardType={placeholder ? "default" : "decimal-pad"}
          maxLength={placeholder ? maxName : 10}
          value={value}
          onChangeText={change}
          selectTextOnFocus={!placeholder}
          selectionColor={c.you}
          style={{
            minHeight: 50,
            borderRadius: 14,
            backgroundColor: c.bg,
            color: c.ink,
            fontSize: 17,
            fontFamily: c.body,
            paddingHorizontal: 14,
          }}
        />
      </View>
    );
  }
  return (
    <GearSheet title={shoe ? "Edit pair" : "Add a pair"} close={close}>
      {(save, busy) => (
        <>
          {field("Shoe name", name, setName, "e.g. Blue daily trainers")}
          <View style={{ gap: 6 }}>
            {field("Starting distance (" + u.unit + ")", start, setStart)}
            <T color={c.sub}>Only count distance outside your saved runs.</T>
          </View>
          <View style={{ gap: 6 }}>
            {field("Distance limit (" + u.unit + ")", target, setTarget)}
            <T color={c.sub}>
              You’ll see a reminder in Profile at this distance.
            </T>
          </View>
          {!shoe?.retired && (
            <Row style={{ gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <T weight="semi" size={16}>
                  Default for new imports
                </T>
                <T color={c.sub}>
                  {isDefault && current && current.id !== shoe?.id
                    ? "Replaces " + current.name + ". "
                    : ""}
                  Includes older files and treadmill runs.
                </T>
              </View>
              <Switch
                accessibilityLabel="Default for new imports"
                value={isDefault}
                onValueChange={choose}
                trackColor={{ true: c.you, false: c.line }}
                thumbColor={isDefault ? c.onAccent : c.sub}
              />
            </Row>
          )}
          {!!error && <T color={c.warning}>{error}</T>}
          <Action
            label={shoe ? "Save changes" : "Add pair"}
            kind="primary"
            loading={busy}
            disabled={busy || !name.trim() || !!error}
            style={{ opacity: !name.trim() || error ? 0.5 : 1 }}
            press={() =>
              save({
                action: "save",
                shoe: {
                  id: shoe?.id ?? randomUUID(),
                  name: name.trim(),
                  starting,
                  limit,
                  isDefault,
                  retired: shoe?.retired ?? false,
                },
              })
            }
          />
        </>
      )}
    </GearSheet>
  );
}

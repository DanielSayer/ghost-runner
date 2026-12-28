import { useState } from "react";
import { Footprints, ChevronRight, Check } from "lucide-react-native";
import { View } from "react-native";
import { identity, type Run } from "../engine/recording";
import { useLibrary } from "../library/session";
import { date } from "../library/runLabel";
import { Button, T, useTheme } from "../ui/theme";
import { useUnits } from "../ui/Appearance";
import { GearSheet } from "./GearSheet";

export function RunShoes({ run }: { run: Run }) {
  const { gear } = useLibrary();
  const c = useTheme(),
    u = useUnits();
  const [open, show] = useState(false);
  const key = identity(run);
  const current = gear.assignments[key];
  const pair = gear.shoes.find((s) => s.id === current);
  const active = gear.shoes.filter((s) => !s.retired);
  if (!pair && !active.length) return null;
  const title = pair
    ? pair.name + (pair.retired ? " (retired)" : "")
    : "Choose shoes";
  return (
    <>
      <Button
        label={"Shoes, " + title}
        press={() => show(true)}
        style={{
          backgroundColor: c.panel,
          borderRadius: c.radius,
          flexDirection: "row",
          gap: 12,
          minHeight: 56,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <Footprints color={c.you} size={19} />
        <T weight="semi" size={15} style={{ flex: 1 }}>
          {title}
        </T>
        <ChevronRight color={c.sub} size={18} />
      </Button>
      {open && (
        <GearSheet title="Shoes for this run" close={() => show(false)}>
          {(save, busy, cancel) => (
            <View>
              <T color={c.sub} style={{ marginBottom: 12 }}>
                {date(run)} · {u.distance(run.distance)}
              </T>
              {[...active, ...(pair?.retired ? [pair] : []), null].map((s) => {
                const id = s?.id ?? null,
                  selected = (current ?? null) === id;
                const name = s?.name ?? "No shoes";
                return (
                  <Button
                    key={id ?? ""}
                    label={name}
                    selected={selected}
                    disabled={busy}
                    press={() =>
                      selected
                        ? cancel()
                        : save({ action: "assign", id, runIds: [key] })
                    }
                    style={{
                      flexDirection: "row",
                      borderColor: c.line,
                      borderTopWidth: 1,
                      gap: 12,
                      minHeight: 60,
                      paddingVertical: 10,
                    }}
                  >
                    <View style={{ flex: 1, gap: 3 }}>
                      <T
                        size={17}
                        weight="semi"
                        color={selected ? c.you : c.ink}
                      >
                        {name}
                      </T>
                      {(s?.isDefault || s?.retired) && (
                        <T color={c.sub}>{s.retired ? "Retired" : "Default"}</T>
                      )}
                    </View>
                    {selected && <Check color={c.you} size={20} />}
                  </Button>
                );
              })}
            </View>
          )}
        </GearSheet>
      )}
    </>
  );
}

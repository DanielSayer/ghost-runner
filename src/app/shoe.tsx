import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { Screen } from "../ui/Screen";
import {
  ScreenHeader,
  ReturnToLibrary,
  useScreenLayout,
} from "../ui/ScreenHeader";
import { Action, Button, Card, Loading, Row, T, useTheme } from "../ui/theme";
import { useLibrary } from "../library/session";
import { count } from "../library/runLabel";
import { useUnits } from "../ui/Appearance";
import { GearSheet } from "../gear/GearSheet";
import { ShoeArt } from "../gear/ShoeArt";
import { ShoeEditor } from "../gear/ShoeEditor";
import { useShoeTotals, Wear } from "../gear/Wear";

export default function Pair() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme(),
    u = useUnits(),
    layout = useScreenLayout();
  const { busy, runs } = useLibrary();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 375;
  const [action, choose] = useState<"edit" | "retire" | "restore" | "delete">();
  const close = () => choose(undefined);
  const item = useShoeTotals().find((t) => t.shoe.id === id);
  if (!item) return busy ? <Loading /> : <ReturnToLibrary />;
  const { shoe, distance } = item;
  const restoring = action === "restore";
  const confirmation = restoring ? "Bring back" : "Retire pair";
  const deleting = action === "delete";
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ ...layout, gap: 16 }}>
        <ScreenHeader
          title={shoe.name}
          subtitle={
            shoe.retired
              ? "Retired"
              : shoe.isDefault
                ? "Default for new imports"
                : "Running shoes"
          }
          action={
            <Action
              label="Edit pair"
              text="Edit"
              press={() => choose("edit")}
            />
          }
        />
        <Card style={{ gap: 22, padding: 20 }}>
          <Row style={{ gap: 8 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T color={c.sub} weight="semi">
                Total distance
              </T>
              <T display size={compact ? 28 : 36}>
                {u.distance(distance, 1)}
              </T>
            </View>
            {width / fontScale >= 300 && (
              <ShoeArt
                width={compact ? 68 : 96}
                color={shoe.retired ? c.sub : shoe.isDefault ? c.you : c.ghost}
              />
            )}
          </Row>
          <Wear item={item} detail />
          <View
            style={{
              gap: 12,
              borderTopWidth: 1,
              borderColor: c.line,
              paddingTop: 16,
            }}
          >
            <Row style={{ flexWrap: "wrap", gap: 4 }}>
              <T color={c.sub}>Starting distance</T>
              <T weight="semi">{u.distance(shoe.starting, 1)}</T>
            </Row>
            <Row style={{ flexWrap: "wrap", gap: 4 }}>
              <T color={c.sub}>{count(item.count, "saved run")}</T>
              <T weight="semi">{u.distance(distance - shoe.starting, 1)}</T>
            </Row>
          </View>
        </Card>
        {!shoe.retired && runs.length > 0 && (
          <Action
            kind="primary"
            label="Assign past runs"
            press={() =>
              router.push({ pathname: "/shoe-runs", params: { id } })
            }
          />
        )}
        <Action
          label={shoe.retired ? "Bring back" : "Retire pair"}
          press={() => choose(shoe.retired ? "restore" : "retire")}
        />
        <Button label="Delete pair" press={() => choose("delete")}>
          <T color={c.destructive} weight="semi">
            Delete pair
          </T>
        </Button>
      </ScrollView>
      {action === "edit" && <ShoeEditor shoe={shoe} close={close} />}
      {(deleting || action === "retire" || restoring) && (
        <GearSheet
          title={deleting ? "Delete pair?" : confirmation + "?"}
          close={close}
        >
          {(save, locked, cancel) => (
            <>
              <T size={16} style={{ lineHeight: 23 }}>
                {deleting
                  ? "This removes " +
                    shoe.name +
                    ", its starting distance and its links to " +
                    count(item.count, "saved run") +
                    ". All runs stay in your library. Retire the pair to keep its history."
                  : restoring
                    ? shoe.name +
                      " will be available for runs again. Your default won’t change."
                    : shoe.name +
                      " will keep its distance and run history. You can bring it back anytime." +
                      (shoe.isDefault
                        ? " New imports will have no default pair."
                        : "")}
              </T>
              <Action
                kind={deleting ? "danger" : "primary"}
                label={deleting ? "Delete pair" : confirmation}
                disabled={locked}
                loading={locked}
                press={() =>
                  save(
                    deleting
                      ? { action: "delete", id: shoe.id }
                      : {
                          action: "save",
                          shoe: {
                            ...shoe,
                            retired: !restoring,
                            isDefault: false,
                          },
                        },
                  )
                }
              />
              <Action label="Cancel" disabled={locked} press={cancel} />
            </>
          )}
        </GearSheet>
      )}
    </Screen>
  );
}

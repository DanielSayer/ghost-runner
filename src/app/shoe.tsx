import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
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
  const { busy } = useLibrary();
  const [action, choose] = useState<"edit" | "retire" | "delete">();
  const close = () => choose(undefined);
  const item = useShoeTotals().find((t) => t.shoe.id === id);
  if (!item) return busy ? <Loading /> : <ReturnToLibrary />;
  const { shoe, distance } = item;
  const retire = shoe.retired ? "Bring back" : "Retire pair";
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
              <T display fit size={36}>
                {u.distance(distance, 1)}
              </T>
            </View>
            <ShoeArt
              width={96}
              color={shoe.retired ? c.sub : shoe.isDefault ? c.you : c.ghost}
            />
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
            <Row>
              <T color={c.sub}>Starting distance</T>
              <T weight="semi">{u.distance(shoe.starting, 1)}</T>
            </Row>
            <Row>
              <T color={c.sub}>{count(item.count, "saved run")}</T>
              <T weight="semi">{u.distance(distance - shoe.starting, 1)}</T>
            </Row>
          </View>
        </Card>
        <Action label={retire} press={() => choose("retire")} />
        <Button label="Delete pair" press={() => choose("delete")}>
          <T color={c.destructive} weight="semi">
            Delete pair
          </T>
        </Button>
      </ScrollView>
      {action === "edit" && <ShoeEditor shoe={shoe} close={close} />}
      {(deleting || action === "retire") && (
        <GearSheet
          title={deleting ? "Delete pair?" : retire + "?"}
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
                  : shoe.retired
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
                label={deleting ? "Delete pair" : retire}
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
                            retired: !shoe.retired,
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

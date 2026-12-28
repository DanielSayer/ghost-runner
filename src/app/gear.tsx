import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { ChevronRight, Plus } from "lucide-react-native";
import { Screen } from "../ui/Screen";
import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { Action, Button, Card, Loading, Row, T, useTheme } from "../ui/theme";
import { useLibrary } from "../library/session";
import { useUnits } from "../ui/Appearance";
import { ShoeArt } from "../gear/ShoeArt";
import { ShoeEditor } from "../gear/ShoeEditor";
import { useShoeTotals, Wear } from "../gear/Wear";

export default function Gear() {
  const c = useTheme(),
    u = useUnits(),
    layout = useScreenLayout();
  const { failed, busy, retry } = useLibrary();
  const [adding, add] = useState(false);
  const totals = useShoeTotals();
  const open = () => add(true);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ ...layout, gap: 20 }}>
        <ScreenHeader
          title="Gear"
          action={
            totals.length ? (
              <Action label="Add pair" icon={Plus} press={open} />
            ) : undefined
          }
        />
        {failed ? (
          <Action label="Retry loading gear" press={retry} />
        ) : !totals.length ? (
          busy ? (
            <Loading />
          ) : (
            <Card style={{ gap: 14, padding: 24, alignItems: "center" }}>
              <ShoeArt width={148} />
              <T display size={23}>
                Track your running shoes
              </T>
              <T
                size={16}
                color={c.sub}
                style={{ textAlign: "center", lineHeight: 23 }}
              >
                Count the distance on each pair and see when it’s time to check
                them.
              </T>
              <Action
                label="Add a pair"
                icon={Plus}
                kind="primary"
                style={{ alignSelf: "stretch", marginTop: 6 }}
                press={open}
              />
            </Card>
          )
        ) : (
          [false, true].map((retired) => {
            const items = totals.filter((t) => t.shoe.retired === retired);
            return items.length ? (
              <View key={String(retired)} style={{ gap: 12 }}>
                <T display size={19}>
                  {retired ? "Retired" : "Running shoes"}
                </T>
                {items.map((item) => {
                  const { shoe, distance } = item;
                  return (
                    <Button
                      key={shoe.id}
                      label={[
                        shoe.name,
                        shoe.isDefault ? "Default" : "",
                        u.distance(distance, 1) +
                          " of " +
                          u.distance(shoe.limit, 1),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      press={() =>
                        router.push({
                          pathname: "/shoe",
                          params: { id: shoe.id },
                        })
                      }
                      style={{ alignItems: "stretch" }}
                    >
                      <Card style={{ gap: 14 }}>
                        <Row style={{ gap: 12 }}>
                          <ShoeArt
                            width={62}
                            color={
                              retired ? c.sub : shoe.isDefault ? c.you : c.ghost
                            }
                          />
                          <View style={{ flex: 1, gap: 3 }}>
                            <T weight="bold" size={18}>
                              {shoe.name}
                            </T>
                            {shoe.isDefault && <T color={c.you}>Default</T>}
                          </View>
                          <ChevronRight color={c.sub} size={19} />
                        </Row>
                        <Wear item={item} />
                      </Card>
                    </Button>
                  );
                })}
              </View>
            ) : null;
          })
        )}
      </ScrollView>
      {adding && <ShoeEditor close={() => add(false)} />}
    </Screen>
  );
}

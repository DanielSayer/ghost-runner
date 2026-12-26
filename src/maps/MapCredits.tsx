import { Linking, Text } from "react-native";
import { useTheme } from "../ui/theme";

export function MapCredits() {
  const c = useTheme();
  return (
    <Text
      style={{
        textAlign: "center",
        fontSize: 11,
        color: c.sub,
        backgroundColor: c.panel,
        paddingVertical: 3,
      }}
    >
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL("https://openfreemap.org/")}
      >
        OpenFreeMap
      </Text>
      {" \u00b7 "}
      <Text
        accessibilityRole="link"
        onPress={() => Linking.openURL("https://openmaptiles.org/")}
      >
        &copy; OpenMapTiles
      </Text>
      {" \u00b7 "}
      <Text
        accessibilityRole="link"
        onPress={() =>
          Linking.openURL("https://www.openstreetmap.org/copyright")
        }
      >
        &copy; OpenStreetMap
      </Text>
    </Text>
  );
}

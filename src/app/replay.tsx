import { useEffect } from "react";
import { router, Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { T, Button, Row, useTheme } from "../theme";
import { Replay } from "../Replay";
import { SaveWarning, useSession } from "../session";

export default function Race() {
  const { pair, select, initialTime, busy, progress, persist } = useSession();
  const c = useTheme();
  const { width } = useWindowDimensions();
  useEffect(
    () => () => {
      if (pair) persist(pair);
    },
    [pair, persist],
  );
  if (!pair)
    return busy ? <ActivityIndicator color={c.you} /> : <Redirect href="/" />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          paddingHorizontal: width < 360 ? 12 : 16,
          paddingBottom: 24,
        }}
      >
        <Row style={{ marginBottom: 12, marginTop: 4 }}>
          <Button
            label="Back to runs"
            press={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
            style={{ width: 72, alignItems: "flex-start" }}
          >
            <Row>
              <ChevronLeft size={22} color={c.you} />
              <T color={c.you}>Runs</T>
            </Row>
          </Button>
          <T display size={24}>
            Race replay
          </T>
          <View style={{ width: 72 }} />
        </Row>
        <SaveWarning />
        <Replay
          initialTime={initialTime}
          progress={progress}
          you={pair[0]}
          ghost={pair[1]}
          swap={() => select([pair[1], pair[0]])}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

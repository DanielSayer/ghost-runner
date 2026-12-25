import { ScreenHeader, useScreenLayout } from "../ui/ScreenHeader";
import { useEffect } from "react";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScrollView, View } from "react-native";
import { Loading } from "../ui/theme";
import { Replay } from "../replay/Replay";
import { SaveWarning, useLibrary, useReplay } from "../library/session";

export default function Race() {
  const layout = useScreenLayout();
  const { busy, groups } = useLibrary();
  const { pair, select, initialTime, progress, persist } = useReplay();

  useEffect(
    () => () => {
      if (pair) persist(pair);
    },
    [pair, persist],
  );
  if (!pair) return busy ? <Loading /> : <Redirect href="/" />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={layout}>
        <View style={{ marginBottom: 14 }}>
          <ScreenHeader
            title={pair[0].effort ? "Segment replay" : "Race replay"}
            subtitle={
              pair[0].effort?.title ??
              groups.find((g) => g.runs.includes(pair[0]))?.name
            }
          />
          <SaveWarning />
        </View>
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

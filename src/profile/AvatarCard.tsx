import { useEffect, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { Check, Pencil, X } from "lucide-react-native";
import Svg, { G } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Action,
  Button,
  Card,
  IconButton,
  Row,
  Segmented,
  T,
  useTheme,
} from "../ui/theme";
import { Sheet } from "../ui/Sheet";
import { useContentWidth } from "../ui/ScreenHeader";
import { keys } from "../storage/banks";
import Storage from "../storage/storage";
import { colours, faces, hats, decodeAvatar, type Avatar } from "./avatar";
import { AvatarPreview, Ghost } from "./Ghost";

function Editor({
  initial,
  close,
  saved,
}: {
  initial: Avatar;
  close: () => void;
  saved: (value: Avatar) => void;
}) {
  const c = useTheme(),
    insets = useSafeAreaInsets(),
    screen = useWindowDimensions();
  const [draft, edit] = useState(initial);
  const [writing, lock] = useState(false),
    [error, fail] = useState(false);
  async function save(done: () => void) {
    if (writing) return;
    lock(true);
    try {
      await Storage.setItem(keys.avatar, JSON.stringify(draft));
      saved(draft);
      done();
    } catch {
      fail(true);
      lock(false);
    }
  }
  return (
    <Sheet
      locked={writing}
      close={close}
      header={(dismiss) => (
        <Row>
          <T display size={20}>
            Edit avatar
          </T>
          <IconButton bare icon={X} label="Cancel" press={() => dismiss()} />
        </Row>
      )}
    >
      {(dismiss) => (
        <ScrollView
          contentContainerStyle={{
            gap: 16,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 18,
          }}
        >
          <View style={{ alignItems: "center" }}>
            <AvatarPreview
              avatar={draft}
              size={Math.min(
                224,
                Math.max(120, screen.height - 515 - insets.bottom - insets.top),
              )}
            />
          </View>
          <View style={{ gap: 6 }}>
            <Row>
              <T weight="semi" size={16}>
                Colour
              </T>
              <T color={c.sub}>{draft.colour}</T>
            </Row>
            <Row style={{ flexWrap: "wrap" }}>
              {(Object.keys(colours) as Avatar["colour"][]).map((colour) => (
                <Button
                  key={colour}
                  label={colour}
                  selected={colour === draft.colour}
                  press={() => edit({ ...draft, colour })}
                >
                  <View
                    style={{
                      width: 37,
                      height: 37,
                      borderRadius: 19,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: colours[colour],
                      borderWidth: 1,
                      borderColor: c.line,
                    }}
                  >
                    {draft.colour === colour && (
                      <Check size={21} color="#14202B" strokeWidth={3} />
                    )}
                  </View>
                </Button>
              ))}
            </Row>
          </View>
          <View style={{ gap: 10 }}>
            <Row>
              <T weight="semi" size={16}>
                Expression
              </T>
              <T color={c.sub}>{draft.face}</T>
            </Row>
            <Row style={{ gap: 8 }}>
              {faces.map((face) => (
                <Button
                  key={face}
                  label={face}
                  selected={face === draft.face}
                  press={() => edit({ ...draft, face })}
                  style={{
                    flex: 1,
                    backgroundColor: c.bg,
                    borderColor: face === draft.face ? c.you : c.line,
                    borderWidth: 2,
                    borderRadius: 16,
                    minHeight: 64,
                  }}
                >
                  <Svg width={48} height={48} viewBox="0 0 50 50">
                    <G>
                      <Ghost avatar={{ ...draft, hat: "None", face }} />
                    </G>
                  </Svg>
                </Button>
              ))}
            </Row>
          </View>
          <View style={{ gap: 10 }}>
            <T weight="semi" size={16}>
              Headwear
            </T>
            <Segmented
              role="radio"
              options={hats.map((value) => ({ value, text: value }))}
              value={draft.hat}
              change={(hat) => edit({ ...draft, hat })}
            />
          </View>
          {error && (
            <T color={c.warning}>Couldn’t save your avatar. Try again.</T>
          )}
          <Action
            kind="primary"
            label="Save avatar"
            loading={writing}
            disabled={writing}
            press={() => save(() => dismiss())}
          />
        </ScrollView>
      )}
    </Sheet>
  );
}
export function AvatarCard() {
  const [avatar, set] = useState<Avatar>();
  const [editing, edit] = useState(false);
  const [error, fail] = useState(false),
    [retry, load] = useState(0);
  const width = useContentWidth(),
    size = Math.min(width - 40, 266);
  useEffect(() => {
    let active = true;
    Storage.getItem(keys.avatar)
      .then(decodeAvatar)
      .then((a) => {
        if (active) set(a);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  if (error)
    return (
      <Card>
        <T>Couldn’t load your avatar.</T>
        <Action
          label="Retry"
          press={() => {
            fail(false);
            load((v) => v + 1);
          }}
        />
      </Card>
    );
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ height: size, alignItems: "center" }}>
        {avatar && <AvatarPreview avatar={avatar} size={size} />}
      </View>
      <Action
        label="Edit avatar"
        icon={Pencil}
        disabled={!avatar}
        press={() => edit(true)}
      />
      {editing && avatar && (
        <Editor initial={avatar} close={() => edit(false)} saved={set} />
      )}
    </Card>
  );
}

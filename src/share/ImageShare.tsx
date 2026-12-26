import { useRef, useState, type ReactNode } from "react";
import { Platform, ScrollView, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Rect } from "react-native-svg";
import { Share2, X } from "lucide-react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { toByteArray } from "base64-js";
import { Sheet } from "../ui/Sheet";
import { Action, IconButton, Row, Segmented, T, useTheme } from "../ui/theme";
function raster(svg: Svg, height: number) {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error()), 10000);
    svg.toDataURL(
      (data) => {
        clearTimeout(timer);
        if (data) resolve(data.replace(/\s/g, ""));
        else reject(Error());
      },
      { width: 1080, height },
    );
  });
}
async function send(svg: Svg, height: number) {
  const data = await raster(svg, height);
  if (Platform.OS === "web") {
    const link = document.createElement("a");
    link.href = "data:image/png;base64," + data;
    link.download = "ghost-runner.png";
    link.click();
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw Error();
  const file = new File(Paths.cache, "ghost-runner-" + Date.now() + ".png");
  try {
    file.create();
    file.write(toByteArray(data));
    await Sharing.shareAsync(file.uri, {
      mimeType: "image/png",
      UTI: "public.png",
    });
  } finally {
    if (file.exists) file.delete();
  }
}
export function ImageShare({
  title,
  caption,
  close,
  children,
}: {
  title: string;
  caption: string;
  close: () => void;
  children: (height: number) => ReactNode;
}) {
  const [height, set] = useState(1080),
    [busy, working] = useState(false),
    [error, fail] = useState(false);
  const svg = useRef<Svg>(null),
    c = useTheme(),
    screen = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const size = Math.floor(
    Math.min(
      screen.width - 56,
      420,
      ((screen.height - insets.top - insets.bottom - 275) * 1080) / height,
    ),
  );
  const w = Math.max(160, size);
  async function share() {
    if (!svg.current || busy) return;
    working(true);
    fail(false);
    try {
      await send(svg.current, height);
    } catch {
      fail(true);
    } finally {
      working(false);
    }
  }
  return (
    <Sheet
      close={close}
      locked={busy}
      header={(dismiss) => (
        <Row>
          <T display size={20}>
            {title}
          </T>
          <IconButton label="Close" bare icon={X} press={() => dismiss()} />
        </Row>
      )}
    >
      {() => (
        <ScrollView
          contentContainerStyle={{
            gap: 14,
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 18,
          }}
        >
          <Segmented
            role="radio"
            options={[
              { value: 1080, text: "Post · 1:1" },
              { value: 1920, text: "Story · 9:16" },
            ]}
            value={height}
            change={(n) => {
              if (!busy) set(n);
            }}
          />
          <Svg
            ref={svg}
            width={w}
            height={(w * height) / 1080}
            viewBox={"0 0 1080 " + height}
            style={{ alignSelf: "center" }}
          >
            <Rect width={1080} height={height} fill={c.bg} />
            {children(height)}
          </Svg>
          <T color={c.sub} style={{ textAlign: "center" }}>
            {caption}
          </T>
          {error && (
            <T color={c.warning}>
              Couldn’t share the image. Try again or take a screenshot.
            </T>
          )}
          <Action
            icon={Share2}
            kind="primary"
            loading={busy}
            disabled={busy}
            label={Platform.OS === "web" ? "Download PNG" : "Share image"}
            press={share}
          />
        </ScrollView>
      )}
    </Sheet>
  );
}

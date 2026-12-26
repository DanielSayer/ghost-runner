import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { useTheme } from "../ui/theme";
import mark from "../brand/mark.json";
import { colours, type Avatar } from "./avatar";

const ink = "#14202B";
function Face({ face }: { face: Avatar["face"] }) {
  if (face === "Shades")
    return (
      <G>
        <Path
          d="M21 17Q31 15.8 42.8 17L42 21Q41.6 24 38 24Q34 24 33.6 20L31.8 20Q31.2 24 27 24Q23 24 22.6 20Z"
          fill={ink}
        />
        <Path
          d="M25 20L26.6 18.4M36.6 20L38.2 18.4"
          stroke="#fff"
          strokeWidth={0.9}
          strokeLinecap="round"
        />
        <Path
          d="M31.5 26Q33 27 35 25.4"
          stroke={ink}
          strokeWidth={1.2}
          strokeLinecap="round"
          fill="none"
        />
      </G>
    );
  const wink = face === "Wink",
    serious = face === "Focused";
  return (
    <G>
      {wink ? (
        <Path
          d="M24.6 21Q26.3 18.3 29 20.3"
          fill="none"
          stroke={ink}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
      ) : (
        <Rect x={25.2} y={17.5} rx={1.85} width={3.7} height={6.2} fill={ink} />
      )}
      <Rect x={35.1} y={17.5} rx={1.85} width={3.7} height={6.2} fill={ink} />
      {!serious && (
        <>
          {!wink && <Circle cx={26.5} cy={19} r={0.65} fill="white" />}
          <Circle cx={36.4} cy={19} r={0.65} fill="white" />
          <Path
            d="M29.6 24.7Q32 28.4 34.4 24.7"
            fill="none"
            stroke={ink}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
          <Path
            d="M22 24.8L24.2 24.8M39.2 24.8H40.5"
            stroke="#FF7384"
            opacity={0.85}
            strokeWidth={1.45}
            strokeLinecap="round"
          />
        </>
      )}
      {serious && (
        <Path
          d="M24 17L29.5 19.4M34.6 19.4L39.2 16.9M30.8 26.4H33.7"
          stroke={ink}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
      )}
    </G>
  );
}
function Hat({ hat }: { hat: Avatar["hat"] }) {
  if (hat === "None") return null;
  if (hat === "Cap")
    return (
      <G>
        <Path
          d="M10 16Q11 3 24 2Q36 1 40 12L36 14L10 17Z"
          fill="#5054C8"
          stroke={ink}
          strokeWidth={1.2}
        />
        <Path d="M22 13Q21 6 27 2.8Q36 2.6 40 12Z" fill="#777CF8" />
        <Path d="M27 14Q36 8 47 11Q50 12 47 13L39 15Z" fill={ink} />
        <Path
          d="M27 14Q36 9 47 11"
          fill="none"
          stroke="#C2C5FF"
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        <Path d="M29 5L31 5L29.8 7H31.8L27.5 11L28.9 8H27Z" fill="#fff" />
        <Rect x={21} y={0.7} width={5} height={2.4} rx={1.2} fill={ink} />
      </G>
    );
  return (
    <G>
      <Path
        d="M11.4 14.6Q26 10.9 41.6 11.9L42.8 16Q26 14.5 10.7 18.7Z"
        fill="#FF6255"
        stroke={ink}
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <Path
        d="M11.7 16.6Q26 12.8 41.4 14"
        stroke="#FFE6CD"
        fill="none"
        strokeWidth={0.85}
      />
      <Circle
        cx={11.8}
        cy={16.8}
        r={2.5}
        fill="#F84840"
        stroke={ink}
        strokeWidth={0.9}
      />
    </G>
  );
}
export function Ghost({ avatar }: { avatar: Avatar }) {
  const colour = colours[avatar.colour];
  return (
    <G>
      {avatar.hat === "Headband" && (
        <Path
          d="M12 16Q7 9 0 12Q3 16 9 16Q2 17 -2 21Q7 23 12 16Z"
          stroke={ink}
          strokeWidth={1}
          fill="#FF6255"
        />
      )}
      <Path
        d={mark.body}
        fill={colour}
        stroke={ink}
        strokeWidth={1.35}
        strokeLinejoin="round"
      />
      <Path
        d="M4.6 39.1Q13 40 17.8 33Q22.6 42 30.1 35Q38 40 42 31L41.8 36Q41 47 30.3 38Q23.7 47 17.1 36Q11 41 4.6 39.1Z"
        fill={ink}
        opacity={0.14}
      />
      <Path
        d="M13.6 25.6Q13.2 28.8 11 32M15 20.5L14.7 22"
        stroke="white"
        opacity={0.68}
        fill="none"
        strokeWidth={1.65}
        strokeLinecap="round"
      />
      <Face face={avatar.face} />
      <Hat hat={avatar.hat} />
    </G>
  );
}
// All sizes use a common 100-unit canvas, including the share artwork.
export function Portrait({ avatar }: { avatar: Avatar }) {
  const colour = colours[avatar.colour],
    c = useTheme();
  return (
    <G>
      <Circle
        cx={50}
        cy={49}
        r={44}
        stroke={colour}
        strokeWidth={0.45}
        strokeOpacity={0.36}
        fill={colour}
        fillOpacity={0.08}
      />
      <Circle cx={50} cy={49} r={38} fill={colour} opacity={0.13} />
      <Ellipse cx={50} cy={84} rx={21} ry={2.8} fill={colour} opacity={0.24} />
      <Path
        d="M7 49H23M14 55H20M3 43H17"
        stroke={colour}
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.66}
      />
      <G transform="translate(15 13) scale(1.43)">
        <Ghost avatar={avatar} />
      </G>
      <Path
        d="M82 9L83.7 14.3L89 16L83.7 17.7L82 23L80.3 17.7L75 16L80.3 14.3Z M18 66L19 69L22 70L19 71L18 74L17 71L14 70L17 69Z"
        fill={c.ink}
      />
      <Circle cx={89} cy={32} r={1.3} fill={colour} />
      <Circle cx={24} cy={18} r={1.4} fill={colour} />
    </G>
  );
}
export function AvatarPreview({
  avatar,
  size,
}: {
  avatar: Avatar;
  size: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Portrait avatar={avatar} />
    </Svg>
  );
}

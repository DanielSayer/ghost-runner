import type { Run } from "../engine/recording";
import { minimumSpan } from "../segments/editorSpan";
import type { Hit } from "./atlas";

export type Selection =
  | { mode: "browse"; near?: Hit[] }
  | { mode: "start"; source: Run; near?: Hit[] }
  | { mode: "finish"; source: Run; start: Hit; near?: Hit[] }
  | { mode: "stretch"; source: Run; start: Hit; end: Hit };

type Event =
  | { type: "clear" }
  | { type: "near"; hits?: Hit[] }
  | { type: "source"; run: Run }
  | { type: "pick"; hit: Hit };

export const tooShort = (start: Hit, end: Hit) => end.d - start.d < minimumSpan;

export function selectStretch(state: Selection, event: Event): Selection {
  switch (event.type) {
    case "clear":
      return { mode: "browse" };
    case "near":
      return state.mode === "stretch" ? state : { ...state, near: event.hits };
    case "source":
      return { mode: "start", source: event.run };
    case "pick":
      if (state.mode === "start" && event.hit.run === state.source)
        return { mode: "finish", source: state.source, start: event.hit };
      if (state.mode === "finish" && event.hit.run === state.source) {
        if (tooShort(state.start, event.hit))
          return { ...state, near: undefined };
        return {
          mode: "stretch",
          source: state.source,
          start: state.start,
          end: event.hit,
        };
      }
      return state;
  }
}

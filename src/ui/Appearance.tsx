import Storage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { orderedWriter } from "../library/catalog";
import { savedPalette, type Palette } from "./palettes";
import { Loading, Theme } from "./theme";

const key = "ghost-theme-v1";
const save = orderedWriter<string>((name) => Storage.setItem(key, name));
const Preference = createContext<{
  select: (p: Palette) => void;
  error: string;
}>({ select: () => {}, error: "" });
export const useAppearance = () => useContext(Preference);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [palette, setPalette] = useState<Palette>();
  const [error, setError] = useState("");
  useEffect(() => {
    Storage.getItem(key).then(
      (name) => setPalette(savedPalette(name)),
      () => {
        setPalette(savedPalette(null));
        setError("Couldn't load your theme. Choose one to save it again.");
      },
    );
  }, []);
  function select(next: Palette) {
    setPalette(next);
    setError("");
    save(next.name).then(
      () => setError(""),
      () => setError("Couldn't save your theme. Tap it to retry."),
    );
  }
  if (!palette) return <Loading />;
  return (
    <Preference.Provider value={{ select, error }}>
      <Theme.Provider value={palette}>{children}</Theme.Provider>
    </Preference.Provider>
  );
}

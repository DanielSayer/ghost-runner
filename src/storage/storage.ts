import Storage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { banks } from "./banks";
import { chunked } from "./chunks";
export default banks(Platform.OS === "android" ? chunked(Storage) : Storage);

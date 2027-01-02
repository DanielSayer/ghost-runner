import Storage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { banks } from "./banks";
import { chunked } from "./chunks";
const device = Platform.OS === "android" ? chunked(Storage) : Storage;
export default { ...banks(device), matchStorage: device };

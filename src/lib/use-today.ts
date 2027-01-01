import { useSyncExternalStore } from "react";
import { localToday } from "./dates";

const never = () => () => {};

// Only the browser knows what day it is here, so the server renders without one.
export const useToday = () => useSyncExternalStore(never, localToday, () => null);

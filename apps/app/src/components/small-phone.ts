import { useWindowDimensions } from "react-native";

/** A phone about 320 points wide: pictures are smaller there, and what another page says as well is left to that page. */
export const useSmallPhone = (): boolean => useWindowDimensions().width < 360;

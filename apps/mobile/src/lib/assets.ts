import type { ImageSourcePropType } from "react-native";

// Metro resolves static images only through require(); keep the single
// allowed require() here instead of scattering lint exceptions.
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const MIKA_IMAGE: ImageSourcePropType = require("../../assets/branding/mika-login.png");

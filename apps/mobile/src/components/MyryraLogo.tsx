import React from "react";
import { SvgXml } from "react-native-svg";

const logo: string = "\u003csvg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" role=\"img\" aria-label=\"MYRYRA Aurora\"\u003e\u003cdefs\u003e\u003clinearGradient id=\"m\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"\u003e\u003cstop stop-color=\"#f5d0fe\"/\u003e\u003cstop offset=\".52\" stop-color=\"#a855f7\"/\u003e\u003cstop offset=\"1\" stop-color=\"#d946ef\"/\u003e\u003c/linearGradient\u003e\u003cfilter id=\"glow\" x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\"\u003e\u003cfeGaussianBlur stdDeviation=\"6\"/\u003e\u003c/filter\u003e\u003c/defs\u003e\u003crect width=\"256\" height=\"256\" rx=\"48\" fill=\"#071126\"/\u003e\u003cpath d=\"M49 202V54L128 143 207 54V202\" fill=\"none\" stroke=\"#a855f7\" stroke-width=\"9\" opacity=\".3\" filter=\"url(#glow)\"/\u003e\u003cpath d=\"M49 202V54L128 143 207 54V202\" fill=\"none\" stroke=\"url(#m)\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/\u003e\u003c/svg\u003e";

export function MyryraLogo() {
  return <SvgXml xml={logo} width={64} height={64} />;
}
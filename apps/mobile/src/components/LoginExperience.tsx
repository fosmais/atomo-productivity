import React from "react";
import {
  Image,
  StyleSheet,
  Text,
  View
} from "react-native";
import Svg, {
  Defs,
  RadialGradient,
  Stop,
  Rect,
  Circle
} from "react-native-svg";
import { MyryraLogo } from "./MyryraLogo";
import { AuthScreen } from "./AuthScreen";
import { MIKA_IMAGE } from "../lib/assets";

export function LoginExperience() {


  return (
    <View style={styles.page}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 400 850" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <RadialGradient id="galaxy" cx="50%" cy="25%" rx="65%" ry="55%">
              <Stop offset="0%" stopColor="#49256C" stopOpacity="0.85" />
              <Stop offset="100%" stopColor="#0C0816" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Rect width="400" height="850" fill="url(#galaxy)" />

          {Array.from({ length: 75 }, (_, i) => (
            <Circle
              key={i}
              cx={(i * 137.51) % 400}
              cy={(i * 73.17) % 850}
              r={i % 9 === 0 ? 1.6 : 0.7}
              fill="#E4D5FF"
              opacity={0.15 + (i % 5) * 0.12}
            />
          ))}
        </Svg>
      </View>

      <View style={styles.brand}>
        <MyryraLogo />
        <View>
          <Text style={styles.brandName}>MYRYRA</Text>
          <Text style={styles.tagline}>YOUR LIFE. IN SYNC.</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.halo} />

        <View style={{ width: 230, height: 230, alignItems: "center", justifyContent: "center" }}>
          <Image
            source={MIKA_IMAGE}
            style={styles.mika}
            onError={() => console.warn("MIKA asset failed to load")}
            resizeMode="contain"
          />
        </View>
      </View>

      <View style={styles.intro}>
        <Text style={styles.eyebrow}>
          MIKA | SUA COMPANHEIRA DIGITAL
        </Text>

        <Text style={styles.headline}>
          {"Seu universo.\nSuas possibilidades."}
        </Text>

        <Text style={styles.description}>
          {"Ol\u00e1! Sou a MIKA. Vamos fazer o seu dia mais interessante?"}
        </Text>
      </View>

      <View style={styles.form}>
        <AuthScreen />
      </View>

      <Text style={styles.footer}>
        MYRYRA | MOBILE AURORA V2
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: "100%",
    flexGrow: 1,
    backgroundColor: "#0C0816",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: "center"
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10
  },
  brandName: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: 4
  },
  tagline: {
    color: "#BAA4E8",
    fontSize: 9,
    letterSpacing: 2
  },
  hero: {
    width: "100%",
    height: 215,
    alignItems: "center",
    justifyContent: "center"
  },
  halo: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1,
    borderColor: "#F59E0B55",
    backgroundColor: "#F59E0B08"
  },
  mika: {
    width: 230,
    height: 230
  },
  intro: {
    width: "100%",
    alignItems: "center",
    gap: 10
  },
  eyebrow: {
    color: "#C4A0FF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4
  },
  headline: {
    color: "#FFFFFF",
    fontSize: 30,
    lineHeight: 35,
    fontWeight: "800",
    textAlign: "center"
  },
  description: {
    color: "#D2C5E8",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center"
  },
  form: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#1C142BDD",
    borderColor: "#493465",
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    marginTop: 22
  },
  footer: {
    color: "#82739C",
    fontSize: 9,
    letterSpacing: 1.5,
    marginTop: 22
  }
});

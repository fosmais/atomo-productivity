import React, { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  View
} from "react-native";
import { MIKA_IMAGE } from "../lib/assets";

export function MikaWelcome() {
  // Lazy state initializer: one stable Animated.Value without reading a ref during render.
  const [motion] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(motion, {
          toValue: -8,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        }),
        Animated.timing(motion, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        })
      ])
    );

    animation.start();
    return () => animation.stop();
  }, [motion]);

  return (
    <View style={styles.container}>
      <View style={styles.stage}>
        <View style={styles.aura} />

        <Text style={[styles.star, { top: 24, left: 24 }]}>
          {"\u2726"}
        </Text>

        <Text style={[styles.star, { bottom: 32, right: 30 }]}>
          {"\u2727"}
        </Text>

        <Animated.View style={{
          transform: [{ translateY: motion }]
        }}>
          <Image
            source={MIKA_IMAGE}
            style={styles.mika}
            resizeMode="contain"
          />
        </Animated.View>
      </View>

      <View style={styles.speech}>
        <View style={styles.identity}>
          <View style={styles.online} />
          <Text style={styles.label}>
            MIKA | SUA ASSISTENTE INTELIGENTE
          </Text>
        </View>

        <Text style={styles.title}>
          {"Ol\u00e1! Sou a MIKA."}
        </Text>

        <Text style={styles.description}>
          Vamos transformar seu dia em algo extraordinario?
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
    marginTop: 8
  },
  stage: {
    width: "100%",
    height: 205,
    alignItems: "center",
    justifyContent: "center"
  },
  aura: {
    position: "absolute",
    width: 156,
    height: 156,
    borderRadius: 78,
    backgroundColor: "#F59E0B",
    opacity: 0.08
  },
  mika: {
    width: 205,
    height: 205
  },
  star: {
    position: "absolute",
    color: "#C4A0FF",
    fontSize: 20
  },
  speech: {
    width: "100%",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#483366",
    backgroundColor: "#1C142B",
    padding: 16
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  online: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#34D399"
  },
  label: {
    color: "#B99AFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1
  },
  title: {
    color: "#FFFFFF",
    fontSize: 21,
    fontWeight: "700",
    marginTop: 10
  },
  description: {
    color: "#D2C5E8",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 5
  }
});

import React from "react";
import { StyleSheet, Text } from "react-native";
import { apiHostLabel } from "../lib/api-errors";

/**
 * Shows which build and backend are running, so a homologation session never
 * validates the wrong version (handover 06/12, plano imediato item 1).
 * Set EXPO_PUBLIC_APP_COMMIT (short SHA) and EXPO_PUBLIC_APP_ENV at build time.
 */
export function buildLabel(): string {
  const commit = process.env.EXPO_PUBLIC_APP_COMMIT?.trim().slice(0, 7) || "local";
  const env = process.env.EXPO_PUBLIC_APP_ENV?.trim() || (__DEV__ ? "dev" : "sem-ambiente");
  return `v0.1.0 · ${commit} · ${env} · API ${apiHostLabel(process.env.EXPO_PUBLIC_MYRYRA_API_URL)}`;
}

export function BuildBadge() {
  return <Text style={styles.badge} accessibilityLabel={`Versão do aplicativo ${buildLabel()}`}>{buildLabel()}</Text>;
}

const styles = StyleSheet.create({
  badge: { color: "#8F7FB0", fontSize: 11, textAlign: "center", marginTop: 8 },
});

import React, { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgendaScreen } from "./AgendaScreen";
import { MykaHistory } from "./MykaHistory";
import { MikaTeacherScreen } from "./MikaTeacherScreen";
import { MyryraLogo } from "./MyryraLogo";
import { buildLabel } from "../lib/build-info";
import { MIKA_IMAGE } from "../lib/assets";

type Screen = "home" | "agenda" | "mika" | "teacher" | "profile";

type Props = {
  userId: string;
  onSignOut: () => void;
};

const modules = [
  { id: "agenda", icon: "\u{1F4C5}", title: "Agenda", description: "Seus compromissos" },
  { id: "mika", icon: "\u2726", title: "MIKA AI", description: "Sua assistente pessoal" },
  { id: "teacher", icon: "\u{1F393}", title: "MIKA Professora", description: "Aprenda e evolua" },
  { id: "profile", icon: "\u25CE", title: "Meu perfil", description: "Sua conta MYRYRA" }
] as const;

export function MobileHome({ userId, onSignOut }: Props) {
  const [screen, setScreen] = useState<Screen>("home");
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.page, {
      paddingTop: insets.top,
      paddingBottom: insets.bottom
    }]}>
      <View style={styles.header}>
        <MyryraLogo />
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>MYRYRA</Text>
          <Text style={styles.tagline}>SEU SONHO, COM DATA MARCADA.</Text>
        </View>
        {screen !== "home" && (
          <Pressable onPress={() => setScreen("home")}>
            <Text style={styles.link}>Inicio</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        key={screen}
        style={{ flex: 1 }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {screen === "home" && (
          <>
            <Text style={styles.eyebrow}>SEU DIA COMEÇA AQUI</Text>
            <Text style={styles.title}>
              Seu sonho,{"\n"}com data marcada.
            </Text>

            <Pressable
              style={styles.hero}
              onPress={() => setScreen("mika")}
            >
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.eyebrow}>MIKA AI</Text>
                <Text style={styles.heroTitle}>
                  {"Ol\u00e1! Vamos organizar seu dia?"}
                </Text>
                <Text style={styles.link}>
                  Conversar com a MIKA {"\u2192"}
                </Text>
              </View>

              <Image
                source={MIKA_IMAGE}
                style={{ width: 110, height: 125 }}
                resizeMode="contain"
              />
            </Pressable>

            <Text style={styles.sectionTitle}>Seu universo</Text>

            <View style={styles.grid}>
              {modules.map(item => (
                <Pressable
                  key={item.id}
                  style={styles.card}
                  onPress={() => setScreen(item.id)}
                >
                  <Text style={styles.icon}>{item.icon}</Text>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.description}>
                    {item.description}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {screen === "agenda" && (
          <AgendaScreen userId={userId} />
        )}

        {screen === "mika" && (
          <MykaHistory userId={userId} />
        )}

        {screen === "teacher" && (
          <MikaTeacherScreen key={userId} userId={userId} />
        )}

        {screen === "profile" && (
          <View style={styles.hero}>
            <View style={{ flex: 1, gap: 20 }}>
              <Text style={styles.heroTitle}>Minha conta</Text>
              <Pressable onPress={onSignOut}>
                <Text style={styles.link}>Sair da MYRYRA</Text>
              </Pressable>
              <Text style={styles.description} accessibilityLabel="Versão do aplicativo">
                {buildLabel()}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.nav}>
        {([
          ["home", "\u2302", "Inicio"],
          ["agenda", "\u{1F4C5}", "Agenda"],
          ["mika", "\u2726", "MIKA"],
          ["teacher", "\u{1F393}", "Aprender"],
          ["profile", "\u25CE", "Perfil"]
        ] as const).map(([id, icon, label]) => (
          <Pressable
            key={id}
            style={styles.navItem}
            accessibilityRole="button"
            accessibilityState={{ selected: screen === id }}
            onPress={() => setScreen(id)}
          >
            <Text style={[
              styles.navIcon,
              screen === id && styles.active
            ]}>{icon}</Text>

            <Text style={[
              styles.navLabel,
              screen === id && styles.active
            ]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#100B1D" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 8
  },
  brand: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 3
  },
  tagline: {
    color: "#BAA4E8",
    fontSize: 8,
    letterSpacing: 2
  },
  content: { padding: 20, gap: 16 },
  eyebrow: {
    color: "#C4A0FF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5
  },
  title: {
    color: "#FFFFFF",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800"
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#291B42",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#503575",
    padding: 18
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700"
  },
  link: {
    color: "#C4A0FF",
    fontSize: 13,
    fontWeight: "700"
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700"
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12
  },
  card: {
    width: "48%",
    minHeight: 120,
    backgroundColor: "#20172F",
    borderRadius: 20,
    padding: 15,
    gap: 8
  },
  icon: { color: "#C4A0FF", fontSize: 26 },
  cardTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700"
  },
  description: {
    color: "#B8A9CE",
    fontSize: 12
  },
  nav: {
    flexDirection: "row",
    backgroundColor: "#191126",
    borderTopWidth: 1,
    borderColor: "#392A50",
    paddingVertical: 10
  },
  navItem: { flex: 1, alignItems: "center", gap: 4 },
  navIcon: { color: "#9384AE", fontSize: 23 },
  navLabel: { color: "#9384AE", fontSize: 10 },
  active: { color: "#C4A0FF" }
});

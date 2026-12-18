import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StatusBar, StyleSheet, Text } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import { MobileHome } from "./src/components/MobileHome";
import { LoginExperience } from "./src/components/LoginExperience";
import { MyryraLogo } from "./src/components/MyryraLogo";
import { MfaChallenge } from "./src/components/MfaChallenge";
import { supabase } from "./src/lib/supabase";
import { registerAuthLifecycle } from "./src/lib/auth-lifecycle";
import { buildLabel } from "./src/lib/build-info";
import { bindDraftOwner, clearAllDrafts } from "./src/lib/draft-store";
import { gateView, INITIAL_GATE, nextGate, type AssuranceResult, type GateState } from "./src/lib/session-gate";

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

async function readAssurance(): Promise<AssuranceResult> {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return { ok: false };
    return { ok: true, currentLevel: data.currentLevel ?? null, nextLevel: data.nextLevel ?? null };
  } catch {
    return { ok: false };
  }
}

function AppContent() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [gate, setGate] = useState<GateState>(INITIAL_GATE);

  const userId = session?.user.id ?? null;
  const accessToken = session?.access_token ?? null;

  // Draft isolation: any user switch or sign-out wipes in-memory drafts.
  useEffect(() => {
    if (!userId) { clearAllDrafts(); return; }
    bindDraftOwner(userId);
  }, [userId]);

  // Re-check assurance whenever the token changes, without unmounting the
  // authenticated UI for the same user.
  useEffect(() => {
    if (!userId || !accessToken) return;
    let cancelled = false;
    void readAssurance().then(result => {
      if (!cancelled) setGate(previous => nextGate(previous, userId, result));
    });
    return () => { cancelled = true; };
  }, [userId, accessToken]);

  useEffect(() => {
    const unregisterLifecycle = registerAuthLifecycle();
    let mounted = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (mounted) { setSession(data.session); setLoading(false); } })
      .catch(() => { if (mounted) setLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!mounted) return;
      // Sign-out resets admission so a later sign-in (even of the same user)
      // always goes through a fresh assurance check before any screen shows.
      if (!next) setGate(INITIAL_GATE);
      setSession(next);
    });
    return () => { mounted = false; subscription.unsubscribe(); unregisterLifecycle(); };
  }, []);

  const handleMfaVerified = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) return;
    setSession(data.session);
    const result = await readAssurance();
    setGate(previous => nextGate(previous, data.session!.user.id, result));
  }, []);

  const view = gateView(loading, userId, gate);

  if (view === "home" && session) {
    return (
      <>
        <StatusBar barStyle="light-content" />
        <MobileHome
          key={session.user.id}
          userId={session.user.id}
          onSignOut={() => { clearAllDrafts(); void supabase.auth.signOut(); }}
        />
      </>
    );
  }

  if (view === "signed_out") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0C0816" }}>
        <StatusBar barStyle="light-content" backgroundColor="#0C0816" />
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <LoginExperience />
          <Text style={styles.build} accessibilityLabel="Versão do aplicativo">{buildLabel()}</Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MyryraLogo />
        <Text style={styles.subtitle}>Seu sonho, com data marcada.</Text>
        {view === "mfa"
          ? <MfaChallenge onVerified={() => void handleMfaVerified()} />
          : <ActivityIndicator style={{ marginTop: 36 }} color="#B98AFF" />}
        <Text style={styles.build}>{buildLabel()}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#110B22" },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  subtitle: { color: "#D5C3FF", fontSize: 16, marginTop: 8 },
  build: { color: "#7E6F99", fontSize: 10, textAlign: "center", marginTop: 24, marginBottom: 12 },
});

import { MobileHome } from "./src/components/MobileHome";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { LoginExperience } from "./src/components/LoginExperience";
import { MyryraLogo } from "./src/components/MyryraLogo";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StatusBar, StyleSheet, Text } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./src/lib/supabase";
import { registerAuthLifecycle } from "./src/lib/auth-lifecycle";
import { MfaChallenge } from "./src/components/MfaChallenge";
import { BuildBadge } from "./src/components/BuildBadge";
import { applyAssurance, gateView, type GateState } from "./src/lib/auth-gate";
import { clearAllDrafts } from "./src/lib/draft-store";

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [gate, setGate] = useState<GateState>({ verifiedUserId: null });
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const sessionUserRef = useRef<string | null>(null);
  const sessionUserId = session?.user.id ?? null;
  useEffect(() => { sessionUserRef.current = sessionUserId; }, [sessionUserId]);

  // Re-evaluate assurance on every token change. For an already verified user this
  // runs in the background: MobileHome stays mounted, so drafts are not lost.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    const userId = session.user.id;
    supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      .then(({ data, error }) => ({ currentLevel: data?.currentLevel ?? null, error: Boolean(error || !data) }))
      .catch(() => ({ currentLevel: null, error: true }))
      .then(result => {
        if (cancelled) return;
        setGate(previous => applyAssurance(sessionUserRef.current, userId, result, previous));
        setCheckedUserId(userId);
      });
    return () => { cancelled = true; };
  }, [session]);

  useEffect(() => {
    const unregisterLifecycle = registerAuthLifecycle();
    let mounted = true;
    supabase.auth.getSession()
      .then(({ data }) => { if (mounted) { setSession(data.session); setLoading(false); } })
      .catch(() => { if (mounted) setLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!mounted) return;
      if (!next) {
        // Sign-out: forget verification and drafts so the next login is re-checked.
        sessionUserRef.current = null;
        setGate({ verifiedUserId: null });
        setCheckedUserId(null);
        clearAllDrafts();
      }
      setSession(next);
    });
    return () => { mounted = false; subscription.unsubscribe(); unregisterLifecycle(); };
  }, []);

  const view = loading ? "loading" : gateView(sessionUserId, gate);

  if (view === "home" && session) {
    return (
      <>
        <StatusBar barStyle="light-content" />
        <MobileHome
          key={session.user.id}
          userId={session.user.id}
          onSignOut={() => void supabase.auth.signOut()}
        />
      </>
    );
  }

  if (view === "signed-out") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0C0816" }}>
        <StatusBar barStyle="light-content" backgroundColor="#0C0816" />
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <LoginExperience />
          <BuildBadge />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // "loading" or "checking": the blocking check finished for this user and
  // did not reach AAL2 -> second factor; otherwise still checking -> spinner.
  const needsSecondFactor = view === "checking" && checkedUserId === sessionUserId;

  return <SafeAreaView style={styles.page}>
    <StatusBar barStyle="light-content" />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <MyryraLogo />
      <Text style={styles.subtitle}>Your life. In sync.</Text>
      {needsSecondFactor
        ? <MfaChallenge key={sessionUserId ?? "none"} onVerified={() => {
            // challengeAndVerify emits a new AAL2 session via onAuthStateChange;
            // re-read it so the gate re-evaluates even if the event is delayed.
            void supabase.auth.getSession().then(({ data }) => { if (data.session) setSession(data.session); });
          }} />
        : <ActivityIndicator style={{ marginTop: 36 }} color="#B98AFF" />}
      <BuildBadge />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#110B22" },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  subtitle: { color: "#D5C3FF", fontSize: 16, marginTop: 8 },
});

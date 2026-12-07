import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { supabase } from "../lib/supabase";

type Enrollment = { factorId: string; secret: string; uri: string };

/**
 * Second-factor step-up.
 * - Verified TOTP factor: challenge + verify, then confirm AAL2.
 * - No verified factor: guided TOTP enrollment inside the app (the API's
 *   native bearer policy requires AAL2, so users without a factor would
 *   otherwise be stuck). No policy is relaxed: the session only advances
 *   after Supabase confirms AAL2.
 */
export function MfaChallenge({ onVerified, showSignOut = true }: { onVerified: () => void; showSignOut?: boolean }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [factorLoading, setFactorLoading] = useState(true);
  const [factorError, setFactorError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const pendingEnrollment = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (error) { setFactorError("Não foi possível consultar o autenticador. Tente entrar novamente."); setFactorLoading(false); return; }
      setFactorId(data?.totp.find(factor => factor.status === "verified")?.id ?? null);
      setFactorLoading(false);
    }).catch(() => { if (active) { setFactorError("Não foi possível carregar o autenticador."); setFactorLoading(false); } });
    return () => {
      active = false;
      // Abandoned enrollment: remove the unverified factor (best effort).
      const stale = pendingEnrollment.current;
      if (stale) void supabase.auth.mfa.unenroll({ factorId: stale }).catch(() => undefined);
    };
  }, []);

  async function startEnrollment() {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        issuer: "MYRYRA",
        friendlyName: `MYRYRA Android ${new Date().toISOString().slice(0, 16)}`,
      });
      if (error || !data || data.type !== "totp") throw new Error(error?.message ?? "Não foi possível iniciar o cadastro.");
      pendingEnrollment.current = data.id;
      setEnrollment({ factorId: data.id, secret: data.totp.secret, uri: data.totp.uri });
    } catch (error) {
      Alert.alert("Cadastro não iniciado", error instanceof Error ? error.message : "Tente novamente.");
    } finally { setBusy(false); }
  }

  async function verify() {
    const target = enrollment?.factorId ?? factorId;
    if (!target || !/^[0-9]{6}$/.test(code)) { Alert.alert("Informe os 6 dígitos do autenticador."); return; }
    setBusy(true);
    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId: target });
      if (challenge.error || !challenge.data) throw new Error(challenge.error?.message ?? "Falha ao iniciar desafio.");
      const result = await supabase.auth.mfa.verify({ factorId: target, challengeId: challenge.data.id, code });
      if (result.error) throw result.error;
      const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data.currentLevel !== "aal2") throw new Error("Autenticação adicional não confirmada.");
      pendingEnrollment.current = null;
      setCode("");
      onVerified();
    } catch (error) { Alert.alert("Código não validado", error instanceof Error ? error.message : "Tente novamente."); }
    finally { setBusy(false); }
  }

  const canVerify = Boolean(enrollment || factorId);
  const hint = factorLoading
    ? "Consultando seu autenticador..."
    : factorError ?? (enrollment
      ? "Adicione a chave abaixo no seu aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Authy) e digite o código de 6 dígitos."
      : factorId
        ? "Digite o código do aplicativo autenticador."
        : "Para usar a MIKA no celular, proteja sua conta com a verificação em duas etapas.");

  return <View style={styles.box}>
    <Text style={styles.title}>Verificação em duas etapas</Text>
    <Text style={styles.hint}>{hint}</Text>
    {!factorLoading && !factorError && !factorId && !enrollment
      ? <Pressable disabled={busy} accessibilityRole="button" onPress={() => void startEnrollment()} style={styles.button}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.action}>Configurar autenticador</Text>}</Pressable>
      : null}
    {enrollment ? <View style={styles.secretBox}>
      <Text selectable style={styles.secret} accessibilityLabel="Chave do autenticador">{enrollment.secret}</Text>
      <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(enrollment.uri).catch(() => Alert.alert("Abra seu aplicativo autenticador e adicione a chave manualmente."))}>
        <Text style={styles.link}>Abrir no aplicativo autenticador</Text>
      </Pressable>
    </View> : null}
    {canVerify ? <>
      <TextInput accessibilityLabel="Código de seis dígitos" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor="#B0A4C7" style={styles.input} />
      <Pressable disabled={busy || factorLoading} accessibilityRole="button" onPress={() => void verify()} style={styles.button}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.action}>Verificar</Text>}</Pressable>
    </> : null}
    {showSignOut ? <Pressable accessibilityRole="button" onPress={() => void supabase.auth.signOut()}><Text style={styles.hint}>Sair</Text></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  box: { marginTop: 32, width: "100%", gap: 16, alignItems: "center" },
  title: { color: "#fff", fontSize: 20, fontWeight: "700" },
  hint: { color: "#D5C3FF", textAlign: "center" },
  input: { color: "#fff", backgroundColor: "#261B3E", borderRadius: 12, padding: 15, width: "100%", textAlign: "center", letterSpacing: 6 },
  button: { backgroundColor: "#793DE5", padding: 16, borderRadius: 12, width: "100%", alignItems: "center" },
  action: { color: "#fff", fontWeight: "700" },
  secretBox: { width: "100%", backgroundColor: "#261B3E", borderRadius: 12, padding: 14, gap: 10, alignItems: "center" },
  secret: { color: "#fff", fontSize: 15, letterSpacing: 2, textAlign: "center" },
  link: { color: "#B98AFF", fontWeight: "700" },
});

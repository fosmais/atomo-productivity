import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { supabase } from "../lib/supabase";
import { decideMfaMode, type MfaMode } from "../lib/auth-gate";

type Enrollment = { factorId: string; secret: string; uri: string; qrSvg: string | null };

function extractSvg(qrCode: string | undefined): string | null {
  if (!qrCode) return null;
  const start = qrCode.indexOf("<svg");
  return start >= 0 ? qrCode.slice(start) : null;
}

/**
 * Second-factor gate for the native app.
 * - User with a verified TOTP factor: challenge + verify.
 * - User without one: enroll a TOTP factor here (standard Supabase MFA flow),
 *   because native API access requires AAL2 for every account.
 * Never bypasses MFA; success is confirmed by reading AAL2 back from the session.
 */
export function MfaChallenge({ onVerified }: { onVerified: () => void }) {
  const [mode, setMode] = useState<MfaMode | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const loadFactors = useCallback(async () => {
    setLoadError(null); setMode(null);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error || !data) throw error ?? new Error("factors");
      setMode(decideMfaMode(data.all.filter(factor => factor.factor_type === "totp")));
    } catch {
      setLoadError("Não foi possível consultar o autenticador. Verifique a conexão e tente novamente.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.mfa.listFactors()
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) setLoadError("Não foi possível consultar o autenticador. Verifique a conexão e tente novamente.");
        else setMode(decideMfaMode(data.all.filter(factor => factor.factor_type === "totp")));
      })
      .catch(() => { if (active) setLoadError("Não foi possível consultar o autenticador. Verifique a conexão e tente novamente."); });
    return () => { active = false; };
  }, []);

  async function startEnrollment() {
    if (!mode || mode.kind !== "enroll") return;
    setBusy(true);
    try {
      // Remove this user's own abandoned, never-verified TOTP factors so a new enrollment can start.
      for (const factorId of mode.staleUnverifiedFactorIds) {
        await supabase.auth.mfa.unenroll({ factorId });
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
      if (error || !data) throw error ?? new Error("Falha ao iniciar cadastro.");
      setEnrollment({ factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qrSvg: extractSvg(data.totp.qr_code) });
    } catch (error) {
      Alert.alert("Cadastro não iniciado", error instanceof Error ? error.message : "Tente novamente.");
    } finally { setBusy(false); }
  }

  async function verify() {
    const factorId = mode?.kind === "verify" ? mode.factorId : enrollment?.factorId;
    if (!factorId || !/^[0-9]{6}$/.test(code)) { Alert.alert("Informe os 6 dígitos do autenticador."); return; }
    setBusy(true);
    try {
      const result = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (result.error) throw result.error;
      const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data.currentLevel !== "aal2") throw new Error("Autenticação adicional não confirmada.");
      setCode("");
      onVerified();
    } catch (error) {
      Alert.alert("Código não validado", error instanceof Error ? error.message : "Tente novamente.");
    } finally { setBusy(false); }
  }

  const needsEnrollStart = mode?.kind === "enroll" && !enrollment;
  const canVerify = mode?.kind === "verify" || Boolean(enrollment);

  return <View style={styles.box}>
    <Text style={styles.title}>Verificação em duas etapas</Text>
    {loadError ? <>
      <Text style={styles.hint}>{loadError}</Text>
      <Pressable accessibilityRole="button" onPress={() => void loadFactors()} style={styles.button}><Text style={styles.action}>Tentar novamente</Text></Pressable>
    </> : !mode ? <ActivityIndicator color="#B98AFF" /> : needsEnrollStart ? <>
      <Text style={styles.hint}>Para proteger seus dados, o app MYRYRA exige um aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Authy ou similar).</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void startEnrollment()} style={styles.button}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.action}>Configurar autenticador</Text>}</Pressable>
    </> : <>
      {enrollment ? <View style={styles.enroll}>
        <Text style={styles.hint}>1. Toque em “Abrir no autenticador”, escaneie o QR code em outro aparelho ou copie a chave abaixo.</Text>
        {enrollment.qrSvg ? <View style={styles.qr}><SvgXml xml={enrollment.qrSvg} width={180} height={180} /></View> : null}
        <Text selectable style={styles.secret} accessibilityLabel="Chave do autenticador">{enrollment.secret}</Text>
        <Pressable accessibilityRole="button" onPress={() => void Linking.openURL(enrollment.uri).catch(() => Alert.alert("Nenhum autenticador encontrado", "Copie a chave manualmente no seu aplicativo autenticador."))}>
          <Text style={styles.link}>Abrir no autenticador</Text>
        </Pressable>
        <Text style={styles.hint}>2. Digite o código de 6 dígitos gerado.</Text>
      </View> : <Text style={styles.hint}>Digite o código do aplicativo autenticador.</Text>}
      <TextInput accessibilityLabel="Código de seis dígitos" value={code} onChangeText={value => setCode(value.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={6} placeholder="000000" placeholderTextColor="#B0A4C7" style={styles.input} />
      <Pressable disabled={busy || !canVerify} accessibilityRole="button" onPress={() => void verify()} style={styles.button}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.action}>Verificar</Text>}</Pressable>
    </>}
    <Pressable accessibilityRole="button" onPress={() => void supabase.auth.signOut()}><Text style={styles.hint}>Sair</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  box: { marginTop: 32, width: "100%", gap: 16, alignItems: "center" },
  title: { color: "#fff", fontSize: 20, fontWeight: "700" },
  hint: { color: "#D5C3FF", textAlign: "center", lineHeight: 21 },
  enroll: { width: "100%", gap: 12, alignItems: "center" },
  qr: { backgroundColor: "#fff", padding: 10, borderRadius: 12 },
  secret: { color: "#fff", fontFamily: "monospace", letterSpacing: 2, textAlign: "center", backgroundColor: "#261B3E", padding: 12, borderRadius: 10 },
  link: { color: "#B98AFF", fontWeight: "700" },
  input: { color: "#fff", backgroundColor: "#261B3E", borderRadius: 12, padding: 15, width: "100%", textAlign: "center", letterSpacing: 6 },
  button: { backgroundColor: "#793DE5", padding: 16, borderRadius: 12, width: "100%", alignItems: "center" },
  action: { color: "#fff", fontWeight: "700" },
});

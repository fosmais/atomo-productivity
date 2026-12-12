import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { supabase } from "../lib/supabase";
import { isMfaRequired, mobileApi } from "../lib/mobile-api";
import { clearDraft, readDraft, writeDraft, type ComposerAttachment } from "../lib/draft-store";
import * as DocumentPicker from "expo-document-picker";
import { MfaChallenge } from "./MfaChallenge";
import { MykaVoiceRecorder } from "./MykaVoiceRecorder";

type Message = { id: string; role: string; content: string; created_at: string };

export function MykaHistory({ userId }: { userId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  // Composer content lives in a per-user store so it survives remounts
  // (navigation, token refresh, MFA step-up) and is wiped on sign-out.
  const [draft, setDraftState] = useState(() => readDraft(userId).text);
  const [attachment, setAttachmentState] = useState<ComposerAttachment | null>(() => readDraft(userId).attachment);
  const [voiceUri, setVoiceUriState] = useState<string | null>(() => readDraft(userId).voiceUri);
  const setDraft = useCallback((text: string) => { setDraftState(text); writeDraft(userId, { text }); }, [userId]);
  const setAttachment = useCallback((value: ComposerAttachment | null) => { setAttachmentState(value); writeDraft(userId, { attachment: value }); }, [userId]);
  const setVoiceUri = useCallback((value: string | null) => { setVoiceUriState(value); writeDraft(userId, { voiceUri: value }); }, [userId]);
  const [transcribing, setTranscribing] = useState(false);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mfaRequired, setMfaRequired] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: conversation, error: conversationError } = await supabase.from("myka_conversations")
        .select("id").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation) { setConversationId(null); setMessages([]); return; }
      setConversationId(conversation.id);
      const { data, error: queryError } = await supabase.from("myka_messages")
        .select("id,role,content,created_at").eq("user_id", userId).eq("conversation_id", conversation.id)
        .order("created_at", { ascending: false }).limit(30);
      if (queryError) throw queryError;
      setMessages(((data ?? []) as Message[]).reverse());
    } catch {
      setError("Histórico indisponível. Confira as permissões e tente novamente.");
    } finally { setLoading(false); }
  }, [userId]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);
  async function chooseAttachment() {
    try {
      const selection = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/png", "image/jpeg", "text/plain"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (selection.canceled) return;
      const file = selection.assets[0];
      if (!file || file.size === 0 || (file.size ?? 0) > 5 * 1024 * 1024) {
        setError("Escolha um arquivo de até 5 MB."); return;
      }
      setAttachment({ uri: file.uri, name: file.name, size: file.size ?? null, mimeType: file.mimeType ?? null }); setError(null);
    } catch { setError("Não foi possível selecionar o arquivo."); }
  }
  async function transcribeVoice() {
    if (!voiceUri || transcribing || sending) return;
    setTranscribing(true); setError(null);
    try {
      const form = new FormData();
      form.append("file", { uri: voiceUri, name: "myka-voice.m4a", type: "audio/mp4" } as unknown as Blob);
      const result = await mobileApi<unknown>("/api/myka/transcribe", { method: "POST", body: form }, userId);
      if (!result || typeof result !== "object" || !("text" in result) || typeof result.text !== "string") throw new Error("Transcrição inválida.");
      setDraft(result.text); setVoiceUri(null);
    } catch (cause) { if (isMfaRequired(cause)) setMfaRequired(true); setError(cause instanceof Error ? cause.message : "Falha na transcrição."); }
    finally { setTranscribing(false); }
  }
  async function send() {
    const content = draft.trim();
    if ((!content && !attachment) || content.length > 1500 || sending || transcribing) return;
    setSending(true); setError(null); setReply(null);
    try {
      const endpoint = attachment ? "/api/myka/analyze-file" : "/api/concierge";
      let body: FormData | string;
      if (attachment) {
        const form = new FormData();
        form.append("file", { uri: attachment.uri, name: attachment.name, type: attachment.mimeType || "application/octet-stream" } as unknown as Blob);
        form.append("question", content || "Analise este arquivo e apresente um resumo objetivo.");
        if (conversationId) form.append("conversationId", conversationId);
        body = form;
      } else {
        body = JSON.stringify({ messages: [{ role: "user", content }], ...(conversationId ? { conversationId } : {}) });
      }
      const result = await mobileApi<unknown>(endpoint, { method: "POST", body }, userId);
      if (!result || typeof result !== "object") throw new Error("Resposta inesperada.");
      const answer = "reply" in result && typeof result.reply === "string" ? result.reply : "analysis" in result && typeof result.analysis === "string" ? result.analysis : null;
      if (!answer) throw new Error("Resposta inesperada.");
      if ("conversationId" in result && typeof result.conversationId === "string") setConversationId(result.conversationId);
      setReply(answer); setDraftState(""); setAttachmentState(null); clearDraft(userId);
      await load();
    } catch (cause) {
      // Never auto-resend: the request may not be idempotent. The draft and
      // attachment stay in place for a manual retry.
      if (isMfaRequired(cause)) setMfaRequired(true);
      setError(cause instanceof Error ? cause.message : "Falha ao enviar mensagem.");
    }
    finally { setSending(false); }
  }
  return <View style={styles.box}>
    <Text style={styles.heading}>MIKA AI</Text>
    <Text style={styles.caption}>Converse com a MIKA · suas sugestões precisam de confirmação antes de serem executadas</Text>
    <TextInput accessibilityLabel="Mensagem para MIKA" multiline maxLength={1500} value={draft} onChangeText={setDraft} placeholder="Como posso ajudar?" placeholderTextColor="#B0A4C7" style={{ color: "#fff", backgroundColor: "#382A52", padding: 12, borderRadius: 10, minHeight: 70 }} />
    <MykaVoiceRecorder onRecorded={setVoiceUri} />
    {voiceUri ? <View style={styles.message}><Text style={styles.content}>Áudio gravado, aguardando transcrição.</Text><Pressable accessibilityRole="button" disabled={transcribing || sending} onPress={() => void transcribeVoice()}><Text style={styles.action}>{transcribing ? "Transcrevendo..." : "Transcrever áudio"}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setVoiceUri(null)}><Text style={styles.action}>Descartar áudio</Text></Pressable></View> : null}
    <Pressable accessibilityRole="button" onPress={() => void chooseAttachment()}><Text style={styles.action}>Selecionar anexo (PDF, imagem ou TXT)</Text></Pressable>
    {attachment ? <View style={styles.message}><Text style={styles.content}>{attachment.name} · {Math.ceil((attachment.size ?? 0) / 1024)} KB</Text><Pressable accessibilityRole="button" onPress={() => setAttachment(null)}><Text style={styles.action}>Remover anexo</Text></Pressable></View> : null}
    <Pressable
  accessibilityRole="button"
  accessibilityLabel="Enviar mensagem para MIKA"
  disabled={sending || transcribing || (!draft.trim() && !attachment)}
  onPress={() => void send()}
  style={{
    backgroundColor: "#793DE5",
    borderRadius: 14,
    minHeight: 54,
    padding: 16,
    alignItems: "center",
    justifyContent: "center",
    opacity: sending || transcribing || (!draft.trim() && !attachment) ? 0.5 : 1
  }}
>
  {sending ? (
    <ActivityIndicator color="#FFFFFF" />
  ) : (
    <Text style={{
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "700"
    }}>
      Enviar mensagem
    </Text>
  )}
</Pressable>
    {reply ? <View style={styles.message}><Text style={styles.role}>MIKA · resposta recente</Text><Text style={styles.content}>{reply}</Text></View> : null}
    <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={styles.action}>Atualizar mensagens</Text></Pressable>
    {mfaRequired ? <MfaChallenge showSignOut={false} onVerified={() => { setMfaRequired(false); setError("Segundo fator confirmado. Sua mensagem foi mantida — toque em Enviar mensagem."); }} /> : null}
    {error ? <Text style={styles.caption}>{error}</Text> : null}
    {loading ? <ActivityIndicator color="#B98AFF" /> : messages.length === 0 ? <Text style={styles.caption}>Nenhuma mensagem encontrada.</Text>
      : messages.map(message => <View key={message.id} style={styles.message}>
          <Text style={styles.role}>{message.role === "assistant" ? "MIKA" : "Você"}</Text>
          <Text style={styles.content}>{message.content}</Text>
        </View>)}
  </View>;
}
const styles = StyleSheet.create({
  box: { width: "100%", marginTop: 24, gap: 12 },
  heading: { color: "#fff", fontSize: 20, fontWeight: "700" },
  caption: { color: "#CDBDE8", fontSize: 13 },
  action: { color: "#B98AFF", fontWeight: "700" },
  message: { padding: 14, borderRadius: 12, backgroundColor: "#261B3E", gap: 6 },
  role: { color: "#B98AFF", fontWeight: "700" },
  content: { color: "#fff", lineHeight: 21 }
});

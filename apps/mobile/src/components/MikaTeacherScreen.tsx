import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { mobileApi } from "../lib/mobile-api";
import {
  LESSON_DURATIONS,
  LESSON_LEVELS,
  validateLessonDraft,
  type LessonDuration,
  type LessonLevel
} from "../lib/lesson-form";

type LessonSession = {
  id: string;
  topic: string;
  level: string;
  status: string;
  duration_minutes: number;
};

export function MikaTeacherScreen({ userId }: { userId: string }) {
  const [sessions, setSessions] = useState<LessonSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<LessonLevel>("iniciante");
  const [duration, setDuration] = useState<LessonDuration>(30);
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);

  async function createLesson() {
    // Single-flight guard: never send the same creation twice, never auto-retry.
    if (inFlight.current) return;
    const checked = validateLessonDraft({ topic, level, durationMinutes: duration });
    if (!checked.ok) { setError(checked.error); return; }
    inFlight.current = true;
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const result = await mobileApi<{ session?: LessonSession }>(
        "/api/mika/lessons/sessions",
        { method: "POST", body: JSON.stringify(checked.payload) },
        userId
      );
      if (!result?.session?.id) throw new Error("Resposta inesperada ao criar a aula.");
      setTopic("");
      setNotice("Aula criada. Ela aparece em Minhas aulas.");
      setSessions(previous => [result.session as LessonSession, ...previous.filter(item => item.id !== result.session!.id)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao criar a aula.");
    } finally {
      inFlight.current = false;
      setCreating(false);
    }
  }

  async function loadSessions() {
    setLoading(true);
    setError("");

    try {
      const result = await mobileApi<{
        sessions: LessonSession[];
      }>("/api/mika/lessons/sessions", {}, userId);

      setSessions(result.sessions ?? []);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Falha ao consultar aulas."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void loadSessions(); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per mounted user (component is keyed by userId)
  }, []);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>MIKA Professora</Text>

      <Text style={styles.description}>
        Aprenda novos assuntos e acompanhe suas aulas.
      </Text>

      <Text style={styles.label}>Nova aula</Text>
      <TextInput
        accessibilityLabel="Assunto da aula"
        value={topic}
        onChangeText={setTopic}
        maxLength={120}
        placeholder="Ex.: frações, inglês para viagem, Excel básico"
        placeholderTextColor="#9C8FB8"
        style={styles.input}
      />
      <Text style={styles.label}>Nível</Text>
      <View style={styles.chips}>
        {LESSON_LEVELS.map(item => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: level === item }}
            onPress={() => setLevel(item)} style={[styles.chip, level === item && styles.chipActive]}>
            <Text style={styles.chipText}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Duração</Text>
      <View style={styles.chips}>
        {LESSON_DURATIONS.map(item => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: duration === item }}
            onPress={() => setDuration(item)} style={[styles.chip, duration === item && styles.chipActive]}>
            <Text style={styles.chipText}>{item} min</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        style={[styles.button, (creating || !topic.trim()) && { opacity: 0.5 }]}
        accessibilityRole="button"
        disabled={creating || !topic.trim()}
        onPress={() => void createLesson()}
      >
        {creating ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Criar aula</Text>}
      </Pressable>
      {!!notice && <Text style={styles.description}>{notice}</Text>}

      <Pressable
        style={styles.secondary}
        accessibilityRole="button"
        disabled={loading}
        onPress={() => void loadSessions()}
      >
        <Text style={styles.buttonText}>Minhas aulas</Text>
      </Pressable>

      {loading && <ActivityIndicator color="#B98AFF" />}

      {!!error && <Text style={styles.error}>{error}</Text>}

      {!loading && !error && sessions.length === 0 && (
        <Text style={styles.description}>
          Nenhuma aula registrada.
        </Text>
      )}

      {sessions.map((session) => (
        <View key={session.id} style={styles.lesson}>
          <Text style={styles.title}>{session.topic}</Text>
          <Text style={styles.description}>
            {session.level} | {session.duration_minutes} min
          </Text>
          <Text style={styles.description}>
            {session.status}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: "#211536",
    borderRadius: 20,
    padding: 18,
    gap: 12
  },
  title: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700"
  },
  description: {
    color: "#D5C3FF",
    lineHeight: 22
  },
  button: {
    backgroundColor: "#7C3AED",
    borderRadius: 12,
    padding: 14,
    alignItems: "center"
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700"
  },
  lesson: {
    backgroundColor: "#302044",
    borderRadius: 12,
    padding: 14,
    gap: 6
  },
  error: {
    color: "#FCA5A5"
  },
  label: { color: "#FFFFFF", fontWeight: "700" },
  input: { color: "#FFFFFF", backgroundColor: "#302044", borderRadius: 12, padding: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: "#503575", paddingVertical: 8, paddingHorizontal: 12 },
  chipActive: { backgroundColor: "#7C3AED", borderColor: "#7C3AED" },
  chipText: { color: "#FFFFFF", fontSize: 13 },
  secondary: { borderRadius: 12, borderWidth: 1, borderColor: "#7C3AED", padding: 14, alignItems: "center" }
});

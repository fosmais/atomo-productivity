import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { mobileApi } from "../lib/mobile-api";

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
    void loadSessions();
  }, []);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>MIKA Professora</Text>

      <Text style={styles.description}>
        Aprenda novos assuntos e acompanhe suas aulas.
      </Text>

      <Pressable
        style={styles.button}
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
  }
});

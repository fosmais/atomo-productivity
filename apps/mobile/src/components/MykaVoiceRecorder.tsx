import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  AudioModule,
  RecordingPresets,
  useAudioRecorder
} from "expo-audio";

type Props = {
  onRecorded: (uri: string) => void;
};

export function MykaVoiceRecorder(props: Props) {
  const [enabled, setEnabled] = useState(false);

  if (!enabled) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setEnabled(true)}
        style={{
          backgroundColor: "#302044",
          borderRadius: 14,
          padding: 14,
          alignItems: "center"
        }}
      >
        <Text style={{ color: "#C4A0FF", fontWeight: "700" }}>
          Ativar microfone
        </Text>
      </Pressable>
    );
  }

  return <NativeVoiceRecorder {...props} />;
}

function NativeVoiceRecorder({ onRecorded }: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const mounted = useRef(true);
  const locked = useRef(false);
  const active = useRef(false);

  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      if (active.current) {
        active.current = false;
        void AudioModule.setAudioModeAsync({
          allowsRecording: false
        }).catch(() => undefined);
      }
    };
  }, []);

  async function resetAudioMode() {
    await AudioModule.setAudioModeAsync({
      allowsRecording: false
    }).catch(() => undefined);
  }

  async function toggleRecording() {
    if (locked.current || !mounted.current) return;

    locked.current = true;
    setBusy(true);
    setError(null);

    try {
      if (active.current) {
        await recorder.stop();

        if (!mounted.current) return;

        active.current = false;
        const uri = recorder.uri;

        await resetAudioMode();

        if (!mounted.current) return;

        setRecording(false);

        if (uri) {
          onRecorded(uri);
        } else {
          setError("Audio indisponivel. Tente novamente.");
        }
      } else {
        const permission =
          await AudioModule.requestRecordingPermissionsAsync();

        if (!mounted.current) return;

        if (!permission.granted) {
          setError("Autorize o acesso ao microfone.");
          return;
        }

        await AudioModule.setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true
        });

        if (!mounted.current) {
          await resetAudioMode();
          return;
        }

        await recorder.prepareToRecordAsync();

        if (!mounted.current) {
          await resetAudioMode();
          return;
        }

        recorder.record();

        active.current = true;
        setRecording(true);
      }
    } catch {
      active.current = false;

      if (mounted.current) {
        try {
          await recorder.stop();
        } catch {
          // Native recorder may already be released.
        }
      }

      await resetAudioMode();

      if (mounted.current) {
        setRecording(false);
        setError("Falha no audio. Tente novamente.");
      }
    } finally {
      locked.current = false;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  async function discardRecording() {
    if (locked.current || !active.current) return;

    locked.current = true;
    setBusy(true);

    try {
      await recorder.stop();
    } catch {
      if (mounted.current) {
        setError("Gravador indisponivel.");
      }
    } finally {
      active.current = false;
      await resetAudioMode();
      locked.current = false;

      if (mounted.current) {
        setRecording(false);
        setBusy(false);
      }
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void toggleRecording()}
        style={{
          backgroundColor: recording ? "#51263C" : "#302044",
          borderRadius: 14,
          padding: 14,
          alignItems: "center"
        }}
      >
        <Text style={{
          color: recording ? "#FCA5A5" : "#C4A0FF",
          fontWeight: "700"
        }}>
          {busy
            ? "Aguarde..."
            : recording
              ? "Finalizar gravacao"
              : "Gravar mensagem de voz"}
        </Text>
      </Pressable>

      {recording && (
        <>
          <Text style={{ color: "#FCA5A5" }}>
            Microfone ativo
          </Text>

          <Pressable
            disabled={busy}
            onPress={() => void discardRecording()}
          >
            <Text style={{ color: "#FCA5A5" }}>
              Cancelar gravacao
            </Text>
          </Pressable>
        </>
      )}

      {error && (
        <Text style={{ color: "#FCA5A5" }}>
          {error}
        </Text>
      )}
    </View>
  );
}

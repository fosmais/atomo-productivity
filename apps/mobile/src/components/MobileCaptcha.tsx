import { useState } from "react";
import { Modal, View, Text, Pressable } from "react-native";
import { WebView } from "react-native-webview";

type Props = {
  visible: boolean;
  onToken: (token: string) => void;
  onClose: () => void;
};

export function MobileCaptcha({
  visible,
  onToken,
  onClose
}: Props) {
  const [failed, setFailed] = useState(false);
  const sitekey = process.env.EXPO_PUBLIC_HCAPTCHA_SITE_KEY;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport"
        content="width=device-width, initial-scale=1">
      <style>
        body {
          background: #110B22;
          color: white;
          font-family: sans-serif;
          text-align: center;
          padding-top: 30px;
        }
      </style>
      <script>
        function send(value) {
          window.ReactNativeWebView.postMessage(
            JSON.stringify(value)
          );
        }
        function ready() {
          hcaptcha.render("captcha", {
            sitekey: ${JSON.stringify(sitekey ?? "")},
            theme: "dark",
            callback: function(token) {
              send({ token: token });
            },
            "expired-callback": function() {
              send({ error: "expired" });
            },
            "error-callback": function() {
              send({ error: "captcha" });
            }
          });
        }
      </script>
      <script
        src="https://js.hcaptcha.com/1/api.js?render=explicit&onload=ready"
        async defer>
      </script>
    </head>
    <body>
      <h3>Verificacao de seguranca</h3>
      <p>Confirme que voce nao e um robo.</p>
      <div id="captcha"></div>
    </body>
    </html>
  `;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={{
        flex: 1,
        backgroundColor: "#110B22",
        paddingTop: 45
      }}>
        <Pressable onPress={onClose} style={{ padding: 20 }}>
          <Text style={{ color: "#B98AFF", fontSize: 18 }}>
            Cancelar
          </Text>
        </Pressable>

        {(!sitekey || failed) ? (
          <Text style={{ color: "#FCA5A5", padding: 20 }}>
            Verificacao indisponivel. Feche e tente novamente.
          </Text>
        ) : visible ? (
          <WebView
            source={{
              html,
              baseUrl: "https://myryra.com"
            }}
            originWhitelist={["https://*"]}
            onShouldStartLoadWithRequest={({ url }) =>
              url === "about:blank" ||
              /^https:\/\/([a-z0-9-]+\.)*(hcaptcha\.com|myryra\.com)(\/|$)/i.test(url)
            }
            javaScriptEnabled
            mixedContentMode="never"
            onError={() => setFailed(true)}
            onMessage={({ nativeEvent }) => {
              try {
                const data = JSON.parse(nativeEvent.data);
                if (typeof data.token === "string" && data.token) {
                  onToken(data.token);
                } else {
                  setFailed(true);
                }
              } catch {
                setFailed(true);
              }
            }}
            style={{ backgroundColor: "#110B22" }}
          />
        ) : null}
      </View>
    </Modal>
  );
}

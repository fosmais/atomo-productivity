import * as Notifications from "expo-notifications";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { ShouldStartLoadRequest, WebViewMessageEvent, WebViewNavigation } from "react-native-webview/lib/WebViewTypes";
import { MyryraLogo } from "./src/components/MyryraLogo";
import { resolveApiBase } from "./src/lib/build-info";
import { answerScript, noticeUrl, parsePushRequest } from "./src/lib/native-push";
import { handlePush } from "./src/lib/notices";
import { APP_USER_AGENT_TAG, BEFORE_LOAD_SCRIPT, decideNavigation, siteHosts, siteStartUrl } from "./src/lib/site-shell";

// Version 3: the app shows the full MYRYRA site (everything published on www.myryra.com),
// so each new feature reaches Android without a new store release.
// Version 4: receives MIKA notices (Firebase) and opens the page each one is about.
const BASE = resolveApiBase() ?? "https://www.myryra.com";
const START_URL = siteStartUrl(BASE);
const HOSTS = siteHosts(BASE);
const BG = "#0C0816";

export default function App() {
  return <SafeAreaProvider><SiteShell /></SafeAreaProvider>;
}

/** Page of the last tapped notice, once: the same tap never reopens it later. */
function takeNotice(): string | null {
  const last = Notifications.getLastNotificationResponse();
  if (!last) return null;
  Notifications.clearLastNotificationResponse();
  return noticeUrl(last.notification.request.content.data, BASE);
}

function SiteShell() {
  const webRef = useRef<WebView>(null);
  const canGoBack = useRef(false);
  // Opened by tapping a notice: starts on its page.
  const [start, setStart] = useState(() => takeNotice() ?? START_URL);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Android back button walks back inside the site before leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack.current && webRef.current) { webRef.current.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []);

  // Notice tapped with the app already open.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      const url = takeNotice();
      if (!url) return;
      if (webRef.current) webRef.current.injectJavaScript(`window.location.href=${JSON.stringify(url)};true;`);
      else setStart(url); // the "sem conexão" screen is showing: it opens on "Tentar de novo"
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((event: WebViewMessageEvent) => {
    const request = parsePushRequest(event.nativeEvent.data, event.nativeEvent.url, HOSTS);
    if (!request) return;
    void handlePush(request).catch(() => ({ permission: "undetermined" as const, device: null }))
      .then(answer => webRef.current?.injectJavaScript(answerScript(request.id, answer)));
  }, []);

  const openOutside = useCallback((url: string) => { void Linking.openURL(url).catch(() => undefined); }, []);

  const onShouldStart = useCallback((request: ShouldStartLoadRequest) => {
    const decision = decideNavigation(request.url, BASE, request.isTopFrame ?? true);
    if (decision === "external") openOutside(request.url);
    return decision === "load";
  }, [openOutside]);

  const onNavigation = useCallback((nav: WebViewNavigation) => { canGoBack.current = nav.canGoBack; }, []);

  const retry = useCallback(() => { setFailed(false); setReady(false); setReloadKey(k => k + 1); }, []);

  return (
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <StatusBar barStyle="light-content" backgroundColor={BG} />
      {failed ? (
        <View style={styles.center}>
          <MyryraLogo />
          <Text style={styles.title}>Sem conexão</Text>
          <Text style={styles.text}>Confira sua internet e tente de novo.</Text>
          <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
            <Text style={styles.buttonText}>Tentar de novo</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          key={reloadKey}
          ref={webRef}
          source={{ uri: start }}
          style={styles.web}
          containerStyle={styles.web}
          originWhitelist={["https://*", "http://*", "about:*", "data:*", "blob:*", "mailto:*", "tel:*", "sms:*", "whatsapp:*", "geo:*", "market:*"]}
          onShouldStartLoadWithRequest={onShouldStart}
          onNavigationStateChange={onNavigation}
          onMessage={onMessage}
          onOpenWindow={event => {
            const url = event.nativeEvent.targetUrl;
            const decision = decideNavigation(url, BASE, true);
            if (decision === "load") webRef.current?.injectJavaScript(`window.location.href=${JSON.stringify(url)};true;`);
            else if (decision === "external") openOutside(url);
          }}
          onLoadEnd={() => setReady(true)}
          onError={() => setFailed(true)}
          onHttpError={() => setReady(true)}
          onRenderProcessGone={() => retry()}
          injectedJavaScriptBeforeContentLoaded={BEFORE_LOAD_SCRIPT}
          applicationNameForUserAgent={APP_USER_AGENT_TAG}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled={false}
          setSupportMultipleWindows
          allowsBackForwardNavigationGestures
          mediaPlaybackRequiresUserAction={false}
          mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          mixedContentMode="never"
          overScrollMode="never"
          textZoom={100}
          webviewDebuggingEnabled={__DEV__}
        />
      )}
      {!ready && !failed && (
        <View style={[StyleSheet.absoluteFill, styles.center, styles.splash]} pointerEvents="none">
          <MyryraLogo />
          <Text style={styles.text}>Seu sonho, com data marcada.</Text>
          <ActivityIndicator style={{ marginTop: 28 }} color="#B98AFF" />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: BG },
  web: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  splash: { backgroundColor: BG },
  title: { color: "#FFFFFF", fontSize: 20, fontWeight: "700", marginTop: 18 },
  text: { color: "#D5C3FF", fontSize: 15, marginTop: 8, textAlign: "center" },
  button: { marginTop: 22, backgroundColor: "#8B5CF6", borderRadius: 999, paddingHorizontal: 26, paddingVertical: 12 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});

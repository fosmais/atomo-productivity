import * as Notifications from "expo-notifications";
import { Linking } from "react-native";
import type { PushAnswer, PushRequest } from "./native-push";

const CHANNEL = "avisos";

// A notice that arrives with the app open is shown too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Answers the page. Android asks for the permission only on "enable", after the person tapped the button. */
export async function handlePush(request: PushRequest): Promise<PushAnswer> {
  if (request.action === "settings") await Linking.openSettings().catch(() => undefined);
  // The channel must exist before the question (Android 13+).
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Avisos da MIKA", importance: Notifications.AndroidImportance.HIGH }).catch(() => null);
  let p = await Notifications.getPermissionsAsync();
  if (request.action === "enable" && !p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  const permission = p.granted ? "granted" as const : p.canAskAgain ? "undetermined" as const : "denied" as const;
  if (permission !== "granted") return { permission, device: null };
  const token = await Notifications.getDevicePushTokenAsync().catch(() => null);
  return { permission, device: typeof token?.data === "string" ? { kind: "token", id: token.data } : null };
}

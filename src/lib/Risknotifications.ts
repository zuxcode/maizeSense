import type { RiskLevel } from "@/constants/Risklevel";
import * as Notifications from "expo-notifications";

// Controls how a notification is presented while the app is in the
// foreground -- without this handler, foreground notifications are
// silently suppressed on both platforms.
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});

let permissionRequestedThisSession = false;

/**
 * Ensures notification permission is granted, requesting it at most
 * once per app session if it hasn't been decided yet (and never
 * re-prompting once the user has explicitly denied it and can't be
 * asked again, per each platform's rules).
 */
export async function ensureNotificationPermission(): Promise<boolean> {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
        return true;
    }
    if (permissionRequestedThisSession && !current.canAskAgain) {
        return false;
    }

    permissionRequestedThisSession = true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
}

interface ReadingSnapshot {
    temperature_c: number;
    humidity_percent: number;
}

const RISK_COPY: Record<
    RiskLevel,
    { title: string; body: (r: ReadingSnapshot) => string }
> = {
    danger: {
        title: "⚠️ Grain storage: danger",
        body: (r) =>
            `Temperature ${r.temperature_c.toFixed(1)}°C, humidity ${
                r.humidity_percent.toFixed(
                    1,
                )
            }% — conditions favor spoilage. Check the store as soon as possible.`,
    },
    warning: {
        title: "Grain storage: warning",
        body: (r) =>
            `Temperature ${r.temperature_c.toFixed(1)}°C, humidity ${
                r.humidity_percent.toFixed(
                    1,
                )
            }% are elevated. Worth keeping an eye on.`,
    },
    safe: {
        title: "Grain storage: back to normal",
        body: (r) =>
            `Temperature ${r.temperature_c.toFixed(1)}°C, humidity ${
                r.humidity_percent.toFixed(
                    1,
                )
            }% are back within the safe range.`,
    },
};

/** Fires a local notification describing a risk-level change. No-ops
 * quietly if permission isn't granted. */
export async function notifyRiskChange(
    risk: RiskLevel,
    reading: ReadingSnapshot,
): Promise<void> {
    const granted = await ensureNotificationPermission();
    if (!granted) {
        return;
    }

    const copy = RISK_COPY[risk];
    await Notifications.scheduleNotificationAsync({
        content: {
            title: copy.title,
            body: copy.body(reading),
            sound: risk === "danger",
        },
        trigger: null, // Deliver immediately.
    });
}

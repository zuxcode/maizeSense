import { calculateRisk } from "@/lib/Risk";
import {
    ensureNotificationPermission,
    notifyRiskChange,
} from "@/lib/Risknotifications";
import type { RiskLevel } from "@/lib/type";
import { useEffect, useRef } from "react";
import type { SensorReading } from "./useSensorPolling";

// Adjust these import paths to wherever useSensorPolling.ts, riskLevel.ts,
// and riskNotifications.ts live in your project structure.

interface UseGrainRiskAlertsOptions {
    /** Send a notification when conditions drop back to "safe" after
     * having been elevated. Defaults to true. */
    notifyOnRecovery?: boolean;
    /** Pause alerting without unmounting the hook. Defaults to true. */
    enabled?: boolean;
}

interface UseGrainRiskAlertsResult {
    /** Risk level for the most recent valid reading, or null if there's
     * no reading yet. */
    riskLevel: RiskLevel | null;
}

/**
 * Classifies each new sensor reading with calculateRisk() and fires a
 * local notification whenever the risk level changes -- escalating to
 * "warning"/"danger", and (optionally) recovering back to "safe". Only
 * fires on a *change*, so a device that's been sitting at "danger" for
 * hours doesn't re-notify on every 30-minute poll.
 *
 * Pass it the `data` from useSensorPolling / useSensorLogger:
 *
 *   const { data } = useSensorLogger(deviceIp);
 *   const { riskLevel } = useGrainRiskAlerts(data);
 */
export function useGrainRiskAlerts(
    reading: SensorReading | null,
    { notifyOnRecovery = true, enabled = true }: UseGrainRiskAlertsOptions = {},
): UseGrainRiskAlertsResult {
    const previousRiskRef = useRef<RiskLevel | null>(null);

    useEffect(() => {
        if (enabled) {
            ensureNotificationPermission();
        }
    }, [enabled]);

    const currentRisk = reading?.valid &&
            reading.temperature_c != null &&
            reading.humidity_percent != null
        ? calculateRisk(reading.temperature_c, reading.humidity_percent)
        : null;

    useEffect(() => {
        if (!enabled || currentRisk === null || reading == null) {
            return;
        }

        const previousRisk = previousRiskRef.current;

        if (currentRisk !== previousRisk) {
            const isEscalation = currentRisk === "warning" ||
                currentRisk === "danger";
            const isRecovery = currentRisk === "safe" && previousRisk !== null;

            if (isEscalation || (isRecovery && notifyOnRecovery)) {
                notifyRiskChange(currentRisk, {
                    temperature_c: reading.temperature_c as number,
                    humidity_percent: reading.humidity_percent as number,
                }).catch(() => {
                    // A failed notification (e.g. permission denied) shouldn't
                    // break the polling/logging pipeline -- swallow it here.
                });
            }
        }

        previousRiskRef.current = currentRisk;
    }, [currentRisk, enabled, notifyOnRecovery, reading]);

    return { riskLevel: currentRisk };
}

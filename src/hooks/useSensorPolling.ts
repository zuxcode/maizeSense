import { normalizeHost } from "@/lib/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";

/**
 * Shape returned by the ESP32's GET /api/sensors endpoint.
 * `valid` is false until the device has completed its first successful
 * DHT22 read; `last_error` may be present even when `valid` is true, if
 * the most recent poll failed but an earlier reading is still cached.
 */
export interface SensorReading {
    valid: boolean;
    temperature_c?: number;
    humidity_percent?: number;
    timestamp_ms?: number;
    last_error?: string;
}

interface UseSensorPollingOptions {
    /** How often to poll, in ms. Defaults to 30 minutes. */
    intervalMs?: number;
    /** Per-request timeout, in ms. Defaults to 8 seconds. */
    timeoutMs?: number;
    /** Set false to pause polling without unmounting the hook. */
    enabled?: boolean;
}

interface UseSensorPollingResult {
    data: SensorReading | null;
    error: Error | null;
    isLoading: boolean;
    lastFetchedAt: number | null;
    /** Fetch immediately, outside the regular interval (e.g. pull-to-refresh). */
    refetch: () => Promise<void>;
}

const DEFAULT_INTERVAL_MS = 1000;
// const DEFAULT_INTERVAL_MS = 30 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Polls `http://{deviceIp}/api/sensors` on a fixed interval (default 30
 * minutes). Stops the JS timer while the app is backgrounded (it mostly
 * wouldn't fire anyway) and, on returning to the foreground, fetches
 * immediately if a full interval has elapsed since the last successful
 * poll -- so a reading isn't stale just because the app sat backgrounded
 * for a while.
 *
 * Usage:
 *   const { data, error, isLoading, refetch } = useSensorPolling(deviceIp);
 */
export function useSensorPolling(
    deviceIp: string | null,
    {
        intervalMs = DEFAULT_INTERVAL_MS,
        timeoutMs = DEFAULT_TIMEOUT_MS,
        enabled = true,
    }: UseSensorPollingOptions = {},
): UseSensorPollingResult {
    const [data, setData] = useState<SensorReading | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);

    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const lastFetchedAtRef = useRef<number | null>(null);
    const mountedRef = useRef(true);

    const fetchOnce = useCallback(async () => {
        if (!deviceIp) {
            return;
        }
        setIsLoading(true);
        try {
            const res = await fetch(
                `http://${normalizeHost(deviceIp)}/api/sensors`,
                {
                    signal: AbortSignal.timeout(timeoutMs),
                },
            );
            if (!res.ok) {
                throw new Error(`Request failed: ${res.status}`);
            }
            const json: SensorReading = await res.json();
            if (!mountedRef.current) return;
            setData(json);
            setError(null);
        } catch (err) {
            if (!mountedRef.current) return;
            setError(
                err instanceof Error
                    ? err
                    : new Error("Unknown error fetching sensor data"),
            );
        } finally {
            if (mountedRef.current) {
                setIsLoading(false);
                lastFetchedAtRef.current = Date.now();
                setLastFetchedAt(lastFetchedAtRef.current);
            }
        }
    }, [deviceIp, timeoutMs]);

    const clearTimer = useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const startTimer = useCallback(() => {
        clearTimer();
        timerRef.current = setInterval(fetchOnce, intervalMs);
    }, [fetchOnce, intervalMs, clearTimer]);

    useEffect(() => {
        mountedRef.current = true;

        if (!enabled || !deviceIp) {
            return () => {
                mountedRef.current = false;
            };
        }

        fetchOnce();
        startTimer();

        const subscription = AppState.addEventListener(
            "change",
            (nextState: AppStateStatus) => {
                if (nextState === "active") {
                    const last = lastFetchedAtRef.current;
                    if (last === null || Date.now() - last >= intervalMs) {
                        fetchOnce();
                    }
                    startTimer(); // Restart so the next tick is a full interval from now.
                } else {
                    clearTimer();
                }
            },
        );

        return () => {
            mountedRef.current = false;
            clearTimer();
            subscription.remove();
        };
    }, [enabled, deviceIp, intervalMs, fetchOnce, startTimer, clearTimer]);

    return { data, error, isLoading, lastFetchedAt, refetch: fetchOnce };
}

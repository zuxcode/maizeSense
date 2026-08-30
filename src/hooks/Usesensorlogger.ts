import { useCallback, useEffect, useRef, useState } from "react";
import {
    getRecentReadings,
    initDatabase,
    insertReading,
    type StoredSensorReading,
} from "../lib/schemas/Sensordb";
import { type SensorReading, useSensorPolling } from "./useSensorPolling";

// Adjust these two import paths to wherever you place useSensorPolling.ts
// and sensorDb.ts in your project structure.

interface UseSensorLoggerOptions {
    /** Poll interval passed through to useSensorPolling. Defaults to 30 minutes. */
    intervalMs?: number;
    /** Per-request timeout passed through to useSensorPolling. */
    timeoutMs?: number;
    /** Pause polling (and therefore logging) without unmounting the hook. */
    enabled?: boolean;
    /** How many recent rows to keep in the returned `history` array. */
    historyLimit?: number;
}

interface UseSensorLoggerResult {
    /** Latest reading fetched from the device (same shape as useSensorPolling). */
    data: SensorReading | null;
    /** Most recent fetch error, if any. */
    error: Error | null;
    isLoading: boolean;
    lastFetchedAt: number | null;
    /** Fetch immediately, outside the regular interval. */
    refetch: () => Promise<void>;
    /** Recent rows from the local SQLite log, newest first. */
    history: StoredSensorReading[];
    /** True once the database has been opened and the table is ready. */
    dbReady: boolean;
    /** Set if opening the database or writing/reading a row failed. */
    dbError: Error | null;
    /** Re-reads `history` from SQLite (e.g. after externally deleting rows). */
    refreshHistory: () => Promise<void>;
}

/**
 * Polls the ESP32's /api/sensors endpoint (via useSensorPolling) and
 * persists every new valid reading to a local SQLite database, so the
 * app keeps a history even across restarts and even if the ESP32 itself
 * is later reset or replaced.
 *
 * Usage:
 *   const { data, history, dbReady, dbError } = useSensorLogger(deviceIp);
 */
export function useSensorLogger(
    deviceIp: string | null,
    {
        intervalMs,
        timeoutMs,
        enabled,
        historyLimit = 100,
    }: UseSensorLoggerOptions = {},
): UseSensorLoggerResult {
    const polling = useSensorPolling(deviceIp, {
        intervalMs,
        timeoutMs,
        enabled,
    });

    const [dbReady, setDbReady] = useState(false);
    const [dbError, setDbError] = useState<Error | null>(null);
    const [history, setHistory] = useState<StoredSensorReading[]>([]);

    // Avoids writing the same cached reading twice if the device hasn't
    // completed a new DHT22 read between two polls.
    const lastLoggedTimestampRef = useRef<number | null>(null);

    useEffect(() => {
        let cancelled = false;
        initDatabase()
            .then(() => {
                if (!cancelled) setDbReady(true);
            })
            .catch((err) => {
                if (!cancelled) {
                    setDbError(
                        err instanceof Error
                            ? err
                            : new Error("Failed to open database"),
                    );
                }
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const refreshHistory = useCallback(async () => {
        try {
            const rows = await getRecentReadings(historyLimit);
            setHistory(rows);
            setDbError(null);
        } catch (err) {
            setDbError(
                err instanceof Error
                    ? err
                    : new Error("Failed to read history"),
            );
        }
    }, [historyLimit]);

    useEffect(() => {
        if (dbReady) {
            refreshHistory();
        }
    }, [dbReady, refreshHistory]);

    useEffect(() => {
        if (!dbReady) return;

        const reading = polling.data;
        if (!reading || !reading.valid || reading.timestamp_ms == null) {
            return;
        }
        if (lastLoggedTimestampRef.current === reading.timestamp_ms) {
            return; // Already logged this exact device reading.
        }

        lastLoggedTimestampRef.current = reading.timestamp_ms;

        insertReading({
            temperature_c: reading.temperature_c ?? 0,
            humidity_percent: reading.humidity_percent ?? 0,
            device_timestamp_ms: reading.timestamp_ms,
        })
            .then(refreshHistory)
            .catch((err) => {
                setDbError(
                    err instanceof Error
                        ? err
                        : new Error("Failed to write reading"),
                );
            });
    }, [polling.data, dbReady, refreshHistory]);

    return {
        data: polling.data,
        error: polling.error,
        isLoading: polling.isLoading,
        lastFetchedAt: polling.lastFetchedAt,
        refetch: polling.refetch,
        history,
        dbReady,
        dbError,
        refreshHistory,
    };
}

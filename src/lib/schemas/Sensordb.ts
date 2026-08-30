import * as SQLite from "expo-sqlite";

const DATABASE_NAME = "maizesense.db";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Lazily opens (and reuses) a single connection to the local database. */
function getDatabase(): Promise<SQLite.SQLiteDatabase> {
    if (!dbPromise) {
        dbPromise = SQLite.openDatabaseAsync(DATABASE_NAME);
    }
    return dbPromise;
}

/**
 * Creates the sensor_readings table if it doesn't exist yet. Safe to
 * call every time the app starts -- CREATE TABLE IF NOT EXISTS is a
 * no-op on subsequent launches.
 *
 * `device_timestamp_ms` is UNIQUE so that re-polling and getting back
 * the same cached reading from the ESP32 (its /api/sensors endpoint
 * only updates every few seconds, while this app polls every 30
 * minutes) never creates duplicate rows -- see insertReading()'s
 * INSERT OR IGNORE.
 */
export async function initDatabase(): Promise<void> {
    const db = await getDatabase();
    await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sensor_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      temperature_c REAL NOT NULL,
      humidity_percent REAL NOT NULL,
      device_timestamp_ms INTEGER NOT NULL,
      recorded_at_ms INTEGER NOT NULL,
      UNIQUE(device_timestamp_ms)
    );
    CREATE INDEX IF NOT EXISTS idx_sensor_readings_recorded_at
      ON sensor_readings (recorded_at_ms);
  `);
}

export interface NewSensorReading {
    temperature_c: number;
    humidity_percent: number;
    /**
     * The ESP32's own `timestamp_ms` from /api/sensors. NOTE: this is
     * milliseconds since the device booted (from esp_timer_get_time()),
     * NOT wall-clock/epoch time -- the ESP32 has no RTC synced to real
     * time in this firmware. Use it only to detect "is this the same
     * reading I already logged", not to plot against real dates; use
     * `recorded_at_ms` (set automatically below, from the phone's clock)
     * for anything date/time related.
     */
    device_timestamp_ms: number;
}

export interface StoredSensorReading extends NewSensorReading {
    id: number;
    recorded_at_ms: number;
}

/** Inserts a reading, silently skipping it if device_timestamp_ms was
 * already logged (see the UNIQUE constraint above). */
export async function insertReading(reading: NewSensorReading): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
        `INSERT OR IGNORE INTO sensor_readings
       (temperature_c, humidity_percent, device_timestamp_ms, recorded_at_ms)
     VALUES (?, ?, ?, ?)`,
        [
            reading.temperature_c,
            reading.humidity_percent,
            reading.device_timestamp_ms,
            Date.now(),
        ],
    );
}

/** Most recent `limit` readings, newest first. */
export async function getRecentReadings(
    limit = 100,
): Promise<StoredSensorReading[]> {
    const db = await getDatabase();
    return db.getAllAsync<StoredSensorReading>(
        `SELECT * FROM sensor_readings ORDER BY recorded_at_ms DESC LIMIT ?`,
        [limit],
    );
}

/** Readings recorded between two phone-clock timestamps (ms), oldest first. */
export async function getReadingsBetween(
    startMs: number,
    endMs: number,
): Promise<StoredSensorReading[]> {
    const db = await getDatabase();
    return db.getAllAsync<StoredSensorReading>(
        `SELECT * FROM sensor_readings
     WHERE recorded_at_ms BETWEEN ? AND ?
     ORDER BY recorded_at_ms ASC`,
        [startMs, endMs],
    );
}

/** Deletes readings recorded before `cutoffMs` -- useful for a periodic
 * "keep the last N days" trim if the table grows large over a long
 * grain-storage season. */
export async function deleteReadingsOlderThan(cutoffMs: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM sensor_readings WHERE recorded_at_ms < ?`, [
        cutoffMs,
    ]);
}

/** Wipes all logged readings. */
export async function clearAllReadings(): Promise<void> {
    const db = await getDatabase();
    await db.execAsync(`DELETE FROM sensor_readings;`);
}

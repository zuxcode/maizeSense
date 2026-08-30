const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

export function formatRelativeTime(
    fromMs: number,
    nowMs: number = Date.now(),
): string {
    const diffSeconds = Math.max(0, Math.round((nowMs - fromMs) / 1000));
    if (diffSeconds < 45) return "just now";
    const diffMinutes = Math.round(diffSeconds / 60);
    if (diffMinutes < 60) {
        return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
    }
    const diffHours = Math.round(diffMinutes / 60);
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
}

function formatClock(date: Date): string {
    const hours = date.getHours();
    const minutes = date.getMinutes().toString().padStart(2, "0");
    const period = hours >= 12 ? "PM" : "AM";
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour12}:${minutes} ${period}`;
}

/**
 * Relative time for anything within the last hour ("12 minutes ago"),
 * otherwise a clock time, with a date prefix once it's not today.
 */
export function formatReadingTimestamp(
    ms: number,
    nowMs: number = Date.now(),
): string {
    const diff = nowMs - ms;
    if (diff < ONE_HOUR_MS) {
        return formatRelativeTime(ms, nowMs);
    }

    const date = new Date(ms);
    const now = new Date(nowMs);
    const isToday = date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();

    if (isToday) {
        return `Today, ${formatClock(date)}`;
    }

    const isYesterday = nowMs - date.getTime() < 2 * ONE_DAY_MS &&
        date.getDate() !== now.getDate();
    const monthDay = date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });

    return isYesterday
        ? `Yesterday, ${formatClock(date)}`
        : `${monthDay}, ${formatClock(date)}`;
}

/** Groups rows (newest first) into day buckets for a sectioned list. */
export function dayBucketLabel(ms: number, nowMs: number = Date.now()): string {
    const date = new Date(ms);
    const now = new Date(nowMs);
    const isToday = date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();
    if (isToday) return "Today";

    const yesterday = new Date(nowMs - ONE_DAY_MS);
    const isYesterday = date.getFullYear() === yesterday.getFullYear() &&
        date.getMonth() === yesterday.getMonth() &&
        date.getDate() === yesterday.getDate();
    if (isYesterday) return "Yesterday";

    return date.toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
}

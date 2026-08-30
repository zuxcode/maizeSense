import { DEFAULT_AP_HOST } from "@/constants/system";
import type { EpsHostName, WifiStatus } from "../type";

export function normalizeHost(host: string) {
    return host
        .trim()
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
}

export async function getDeviceStatus(
    host: string,
    signal?: AbortSignal,
): Promise<WifiStatus> {
    const normalizedHost = normalizeHost(host);

    const response = await fetch(`http://${normalizedHost}/api/status`, {
        method: "GET",
        signal,
    });

    if (!response.ok) {
        throw new Error(`Device returned HTTP ${response.status}`);
    }

    return response.json();
}

export async function getEpsHostName(
    signal?: AbortSignal,
): Promise<EpsHostName> {
    const response = await fetch(`http://${DEFAULT_AP_HOST}/api/mdns`, {
        method: "GET",
        signal,
    });

    if (!response.ok) {
        throw new Error(`Device returned HTTP ${response.status}`);
    }

    return response.json();
}

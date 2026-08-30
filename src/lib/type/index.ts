export type ConnectionState =
    | "idle"
    | "checking"
    | "connecting"
    | "connected"
    | "error";

export interface EpsHostName {
    hostname: string;
    url: string;
    service: string;
}

export interface WifiStatus {
    device: string;
    status: "online" | "offline";
    wifi: {
        connected: boolean;
        ssid: string;
        ip: string;
        gateway: string;
        netmask: string;
        rssi: number;
    };
}

export type RiskLevel = "safe" | "warning" | "danger";

export type SensorState = "safe" | "warning" | "danger" | "offline";

export type DeviceState = "connecting" | "connected" | "offline";

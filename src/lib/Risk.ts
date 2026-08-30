import type { RiskLevel } from "./type";

export type MetricStatus = "normal" | "elevated" | "high" | "offline";

export const Range = {
    temperature: {
        safe: {
            LO: 17,
            Hi: 23,
        },
        warning: {
            LO: 23,
            Hi: 30,
        },
        danger: 30,
    },

    humidity: {
        safe: {
            LO: 50,
            Hi: 65,
        },
        warning: {
            LO: 65,
            Hi: 70,
        },
        danger: 70,
    },
} as const;

export function getTemperatureState(temperature: number): RiskLevel {
    if (temperature >= Range.temperature.danger) {
        return "danger";
    }

    if (
        temperature >= Range.temperature.warning.LO &&
        temperature < Range.temperature.warning.Hi
    ) {
        return "warning";
    }

    if (
        temperature >= Range.temperature.safe.LO &&
        temperature < Range.temperature.safe.Hi
    ) {
        return "safe";
    }

    // Below the recommended safe range.
    return "danger";
}

export function getHumidityState(humidity: number): RiskLevel {
    if (humidity >= Range.humidity.danger) {
        return "danger";
    }

    if (
        humidity >= Range.humidity.warning.LO &&
        humidity < Range.humidity.warning.Hi
    ) {
        return "warning";
    }

    if (
        humidity >= Range.humidity.safe.LO && humidity < Range.humidity.safe.Hi
    ) {
        return "safe";
    }

    // Below the recommended safe range.
    return "danger";
}

export function calculateRisk(
    temperature: number,
    humidity: number,
): RiskLevel {
    if (
        temperature >= Range.temperature.danger ||
        humidity >= Range.humidity.danger
    ) {
        return "danger";
    }

    if (
        temperature >= Range.temperature.warning.LO ||
        humidity >= Range.humidity.warning.LO
    ) {
        return "warning";
    }

    return "safe";
}

export function getTemperatureStatus(temperature: number): MetricStatus {
    if (temperature >= Range.temperature.danger) return "high";
    if (temperature >= Range.temperature.safe.Hi) return "elevated";
    return "normal";
}

export function getHumidityStatus(humidity: number): MetricStatus {
    if (humidity >= Range.humidity.danger) return "high";
    if (humidity >= Range.humidity.safe.Hi) return "elevated";
    return "normal";
}

export const RISK_COLORS: Record<RiskLevel, string> = {
    safe: "#35D07F",
    warning: "#F2B84B",
    danger: "#EF5350",
};

export const RISK_LABELS: Record<RiskLevel, string> = {
    safe: "SAFE",
    warning: "WARNING",
    danger: "HIGH RISK",
};

export const METRIC_STATUS_CONFIG: Record<
    MetricStatus,
    { label: string; color: string; tint: string; iconBg: string }
> = {
    normal: {
        label: "Normal",
        color: "#35D07F",
        tint: "#13271F",
        iconBg: "#1B3A2B",
    },
    elevated: {
        label: "Elevated",
        color: "#F2B84B",
        tint: "#292417",
        iconBg: "#3A2F16",
    },
    high: {
        label: "High",
        color: "#EF5350",
        tint: "#2B181B",
        iconBg: "#3E2024",
    },
    offline: {
        label: "No data",
        color: "#5C6577",
        tint: "#131925",
        iconBg: "#202735",
    },
};

import { useEspHostnameStore } from "@/lib/stores/use-esp-hostname-store";
import type { WifiStatus } from "@/lib/type";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

export function ConnectedNetworkCard({
    status,
    onRefresh,
    refreshing,
}: {
    status: WifiStatus;
    onRefresh: () => void;
    refreshing: boolean;
}) {
    const connected = status.wifi.connected;

    const [disconnecting, setDisconnecting] = useState(false);

    const hostnameUrl = useEspHostnameStore((state) => state.url);

    const handleDisconnect = async () => {
        setDisconnecting(true);

        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 3000);

        try {
            const response = await fetch(`${hostnameUrl}/api/reset`, {
                method: "POST",
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error("The ESP32 rejected the disconnect request.");
            }
        } catch (error) {
            if (controller.signal.aborted) {
                // The ESP may disconnect before the response reaches the phone.
                console.log("Disconnect request aborted/timed out");
            } else {
                console.error("Failed to disconnect ESP32:", error);
            }
        } finally {
            setDisconnecting(false);
            clearTimeout(timeout);
        }
    };

    return (
        <View
            style={[
                styles.networkCard,
                connected
                    ? styles.networkCardConnected
                    : styles.networkCardDisconnected,
            ]}
        >
            {/* Header */}
            <View style={styles.networkHeader}>
                <View style={styles.networkIcon}>
                    <Ionicons
                        name={connected ? "wifi" : "wifi-outline"}
                        size={23}
                        color={connected ? "#35D07F" : "#EF5350"}
                    />
                </View>

                <View style={styles.networkHeaderContent}>
                    <Text style={styles.networkTitle}>
                        {connected
                            ? "Connected network"
                            : "Network disconnected"}
                    </Text>

                    <View style={styles.networkStatusRow}>
                        <View
                            style={[
                                styles.networkStatusDot,
                                connected
                                    ? styles.networkStatusDotOnline
                                    : styles.networkStatusDotOffline,
                            ]}
                        />

                        <Text
                            style={[
                                styles.networkStatusText,
                                connected
                                    ? styles.networkStatusTextOnline
                                    : styles.networkStatusTextOffline,
                            ]}
                        >
                            {connected ? "Online" : "Offline"}
                        </Text>
                    </View>
                </View>

                <Pressable
                    style={styles.networkRefreshButton}
                    onPress={onRefresh}
                    disabled={refreshing || disconnecting}
                >
                    {refreshing
                        ? <ActivityIndicator size="small" color="#8B93A7" />
                        : (
                            <Ionicons
                                name="refresh-outline"
                                size={19}
                                color="#8B93A7"
                            />
                        )}
                </Pressable>
            </View>

            {/* SSID */}
            <View style={styles.ssidContainer}>
                <Ionicons name="radio-outline" size={18} color="#737C90" />

                <View style={styles.ssidContent}>
                    <Text style={styles.networkLabel}>Wi-Fi network</Text>

                    <Text style={styles.ssid} numberOfLines={1}>
                        {status.wifi.ssid || "Unknown network"}
                    </Text>
                </View>
            </View>

            {/* Network information */}
            <View style={styles.networkInfoGrid}>
                <NetworkInfo
                    icon="globe-outline"
                    label="IP address"
                    value={status.wifi.ip}
                />

                <NetworkInfo
                    icon="git-network-outline"
                    label="Gateway"
                    value={status.wifi.gateway}
                />

                <NetworkInfo
                    icon="pulse-outline"
                    label="Signal"
                    value={status.wifi.rssi ? `${status.wifi.rssi} dBm` : "—"}
                />

                <NetworkInfo
                    icon="shield-checkmark-outline"
                    label="Netmask"
                    value={status.wifi.netmask}
                />
            </View>

            {/* Disconnect */}
            {connected && (
                <Pressable
                    style={[
                        styles.disconnectButton,
                        disconnecting && styles.disconnectButtonDisabled,
                    ]}
                    onPress={handleDisconnect}
                    disabled={disconnecting}
                >
                    {disconnecting
                        ? <ActivityIndicator size="small" color="#F18B8B" />
                        : (
                            <Ionicons
                                name="wifi-outline"
                                size={18}
                                color="#EF5350"
                            />
                        )}

                    <Text style={styles.disconnectButtonText}>
                        {disconnecting
                            ? "Disconnecting..."
                            : "Disconnect from network"}
                    </Text>
                </Pressable>
            )}
        </View>
    );
}

function NetworkInfo({
    icon,
    label,
    value,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    value: string;
}) {
    return (
        <View style={styles.networkInfoItem}>
            <View style={styles.networkInfoIcon}>
                <Ionicons name={icon} size={16} color="#737C90" />
            </View>

            <View style={styles.networkInfoContent}>
                <Text style={styles.networkInfoLabel}>{label}</Text>

                <Text style={styles.networkInfoValue} numberOfLines={1}>
                    {value || "—"}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    networkCard: {
        backgroundColor: "#111722",
        borderWidth: 1,
        borderRadius: 20,
        padding: 16,
        marginBottom: 20,
        marginTop: 18,
    },

    networkCardConnected: {
        borderColor: "#24583D",
    },

    networkCardDisconnected: {
        borderColor: "#51262B",
    },

    networkHeader: {
        flexDirection: "row",
        alignItems: "center",
    },

    networkIcon: {
        width: 46,
        height: 46,
        borderRadius: 14,
        backgroundColor: "#1A222F",
        alignItems: "center",
        justifyContent: "center",
    },

    networkHeaderContent: {
        flex: 1,
        marginLeft: 12,
    },

    networkTitle: {
        color: "#FFFFFF",
        fontSize: 14,
        fontWeight: "700",
    },

    networkStatusRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 5,
    },

    networkStatusDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        marginRight: 6,
    },

    networkStatusDotOnline: {
        backgroundColor: "#35D07F",
    },

    networkStatusDotOffline: {
        backgroundColor: "#EF5350",
    },

    networkStatusText: {
        fontSize: 11,
        fontWeight: "600",
    },

    networkStatusTextOnline: {
        color: "#79B997",
    },

    networkStatusTextOffline: {
        color: "#F18B8B",
    },

    networkRefreshButton: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: "#181F2C",
        alignItems: "center",
        justifyContent: "center",
    },

    ssidContainer: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 18,
        paddingTop: 15,
        borderTopWidth: 1,
        borderTopColor: "#1D2431",
    },

    ssidContent: {
        flex: 1,
        marginLeft: 10,
    },

    networkLabel: {
        color: "#737C90",
        fontSize: 10,
        marginBottom: 3,
    },

    ssid: {
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: "700",
    },

    networkInfoGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        marginTop: 15,
        paddingTop: 5,
    },

    networkInfoItem: {
        width: "50%",
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 9,
    },

    networkInfoIcon: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: "#181F2C",
        alignItems: "center",
        justifyContent: "center",
    },

    networkInfoContent: {
        flex: 1,
        marginLeft: 8,
    },

    networkInfoLabel: {
        color: "#626C80",
        fontSize: 9,
        marginBottom: 2,
    },

    networkInfoValue: {
        color: "#BFC7D6",
        fontSize: 11,
        fontWeight: "500",
    },

    disconnectButton: {
        height: 46,
        marginTop: 15,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#51262B",
        backgroundColor: "#1A1519",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },

    disconnectButtonDisabled: {
        opacity: 0.6,
    },

    disconnectButtonText: {
        color: "#EF5350",
        fontSize: 12,
        fontWeight: "700",
    },
});

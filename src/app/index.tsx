import { useGrainRiskAlerts } from "@/hooks/Usegrainriskalerts";
import { useSensorLogger } from "@/hooks/Usesensorlogger";
import {
  calculateRisk,
  getHumidityState,
  getTemperatureState,
} from "@/lib/Risk";
import { useEspHostnameStore } from "@/lib/stores/use-esp-hostname-store";
import type {
  DeviceState,
  RiskLevel,
  SensorState,
  WifiStatus,
} from "@/lib/type";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// type RiskLevel = "safe" | "warning" | "danger";

// type SensorState = "safe" | "warning" | "danger" | "offline";

// type DeviceState = "connecting" | "connected" | "offline";

// interface WifiStatus {
//   status?: string;
//   device?: string;
//   ip?: string;
//   uptime?: number;
//   sensor?: {
//     name?: string;
//     status?: string;
//   };
// }

const STATUS_INTERVAL = 5_000;
const STATUS_TIMEOUT = 3_000;

function formatLastUpdated(timestamp: number | null) {
  if (!timestamp) {
    return "No reading available";
  }

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));

  if (seconds < 5) {
    return "Updated just now";
  }

  if (seconds < 60) {
    return `Updated ${seconds}s ago`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes === 1) {
    return "Updated 1 min ago";
  }

  return `Updated ${minutes} mins ago`;
}

export default function DashboardScreen() {
  const hostnameUrl = useEspHostnameStore((state) => state.url);

  const { data, error, lastFetchedAt, refetch } = useSensorLogger(hostnameUrl);

  const [deviceState, setDeviceState] = useState<DeviceState>("connecting");

  const [WifiStatus, setDeviceStatus] = useState<WifiStatus | null>(null);

  const [statusError, setStatusError] = useState<Error | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const [now, setNow] = useState(Date.now());

  /*
   * Keep the UI clock updated so that
   * "Updated 10s ago" changes automatically.
   */
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 5_000);

    return () => clearInterval(timer);
  }, []);

  /*
   * Check whether the ESP32 HTTP server is alive.
   */
  const checkDeviceStatus = useCallback(async () => {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, STATUS_TIMEOUT);

    try {
      const response = await fetch(`${hostnameUrl}/api/status`, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`ESP32 status request failed: ${response.status}`);
      }

      const status: WifiStatus = await response.json();

      setDeviceStatus(status);
      setStatusError(null);
      setDeviceState("connected");
    } catch (err) {
      const deviceError = err instanceof Error
        ? err
        : new Error("Unable to reach ESP32");

      setStatusError(deviceError);
      setDeviceState("offline");
    } finally {
      clearTimeout(timeout);
    }
  }, [hostnameUrl]);

  /*
   * Initial status check + heartbeat.
   */
  useEffect(() => {
    checkDeviceStatus();

    const interval = setInterval(() => {
      checkDeviceStatus();
    }, STATUS_INTERVAL);

    return () => clearInterval(interval);
  }, [checkDeviceStatus]);

  /*
   * Manual refresh.
   */
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);

    try {
      await Promise.all([checkDeviceStatus(), refetch()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [checkDeviceStatus, refetch]);

  /*
   * Sensor values.
   *
   * Do not convert missing data to zero.
   * Zero could be interpreted as a real sensor reading.
   */
  const temperature = data?.temperature_c ?? null;

  const humidity = data?.humidity_percent ?? null;

  /*
   * Sensor state.
   */
  const temperatureState: SensorState =
    deviceState !== "connected" || temperature === null
      ? "offline"
      : getTemperatureState(temperature);

  const humidityState: SensorState =
    deviceState !== "connected" || humidity === null
      ? "offline"
      : getHumidityState(humidity);

  /*
   * Overall risk.
   *
   * Never calculate risk using stale/offline data.
   */
  const risk = useMemo<RiskLevel | null>(() => {
    if (
      deviceState !== "connected" ||
      temperature === null ||
      humidity === null
    ) {
      return null;
    }

    return calculateRisk(temperature, humidity);
  }, [deviceState, temperature, humidity]);

  const riskConfig = {
    safe: {
      label: "SAFE",
      description: "Storage conditions are within the recommended range.",
      icon: "checkmark-circle" as const,
      color: "#35D07F",
      background: "#10251C",
      border: "#20563C",
    },

    warning: {
      label: "WARNING",
      description: "Storage conditions require attention.",
      icon: "warning" as const,
      color: "#F2B84B",
      background: "#292317",
      border: "#5C4A1C",
    },

    danger: {
      label: "HIGH RISK",
      description:
        "Current conditions may increase the risk of maize deterioration.",
      icon: "alert-circle" as const,
      color: "#EF5350",
      background: "#2B181B",
      border: "#653036",
    },
  };

  const currentRisk = risk !== null ? riskConfig[risk] : null;

  /*
   * Device presentation configuration.
   */
  const deviceConfig = {
    connecting: {
      label: "Connecting",
      description: "Checking connection with your MaizeSense device.",
      color: "#F2B84B",
      background: "#211B10",
      border: "#4C3B19",
      icon: "sync-outline" as const,
    },

    connected: {
      label: "Device Online",
      description: "MaizeSense is connected and sending sensor data.",
      color: "#35D07F",
      background: "#0F2119",
      border: "#1A4732",
      icon: "wifi-outline" as const,
    },

    offline: {
      label: "Device Offline",
      description: "The ESP32 cannot currently be reached.",
      color: "#EF5350",
      background: "#251719",
      border: "#513033",
      icon: "cloud-offline-outline" as const,
    },
  };

  const currentDevice = deviceConfig[deviceState];

  const deviceIp = WifiStatus?.wifi.ssid ?? hostnameUrl;

  useGrainRiskAlerts(data);

  /*
   * Sensor card configuration.
   */
  const temperatureColors = {
    safe: {
      background: "#10251C",
      border: "#20563C",
      icon: "#35D07F",
      iconBackground: "#183B2B",
      status: "Normal",
      text: "#35D07F",
    },

    warning: {
      background: "#292317",
      border: "#5C4A1C",
      icon: "#F2B84B",
      iconBackground: "#3A3018",
      status: "Attention",
      text: "#F2B84B",
    },

    danger: {
      background: "#2B181B",
      border: "#653036",
      icon: "#EF5350",
      iconBackground: "#432125",
      status: "High",
      text: "#EF5350",
    },

    offline: {
      background: "#131925",
      border: "#242B38",
      icon: "#697287",
      iconBackground: "#202735",
      status: "Unavailable",
      text: "#697287",
    },
  }[temperatureState];

  const humidityColors = {
    safe: {
      background: "#10251C",
      border: "#20563C",
      icon: "#35D07F",
      iconBackground: "#183B2B",
      status: "Normal",
      text: "#35D07F",
    },

    warning: {
      background: "#292317",
      border: "#5C4A1C",
      icon: "#F2B84B",
      iconBackground: "#3A3018",
      status: "Attention",
      text: "#F2B84B",
    },

    danger: {
      background: "#2B181B",
      border: "#653036",
      icon: "#EF5350",
      iconBackground: "#432125",
      status: "High",
      text: "#EF5350",
    },

    offline: {
      background: "#131925",
      border: "#242B38",
      icon: "#697287",
      iconBackground: "#202735",
      status: "Unavailable",
      text: "#697287",
    },
  }[humidityState];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#35D07F"
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <View style={styles.brandRow}>
              <View style={styles.brandMark}>
                <Ionicons name="leaf-outline" size={18} color="#35D07F" />
              </View>

              <Text style={styles.greeting}>MaizeSense</Text>
            </View>

            <Text style={styles.subtitle}>Smart maize storage monitoring</Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.notificationButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Device connection status */}
        <View
          style={[
            styles.WifiStatus,
            {
              backgroundColor: currentDevice.background,
              borderColor: currentDevice.border,
            },
          ]}
        >
          <View
            style={[
              styles.onlineDot,
              {
                backgroundColor: currentDevice.color,
              },
            ]}
          />

          <Text
            style={[
              styles.onlineText,
              {
                color: currentDevice.color,
              },
            ]}
          >
            {currentDevice.label}
          </Text>

          <View style={styles.statusDivider} />

          <Ionicons
            name={currentDevice.icon}
            size={16}
            color={currentDevice.color}
          />

          <Text
            style={[
              styles.deviceIp,
              deviceState === "offline" && styles.deviceIpOffline,
            ]}
            numberOfLines={1}
          >
            {deviceState === "connecting"
              ? "Checking connection..."
              : deviceState === "connected"
              ? deviceIp
              : "ESP32 unreachable"}
          </Text>
        </View>

        {/* Offline / connection alert */}
        {deviceState !== "connected" && (
          <View
            style={[
              styles.connectionAlert,
              deviceState === "offline"
                ? styles.offlineAlert
                : styles.connectingAlert,
            ]}
          >
            <View
              style={[
                styles.connectionAlertIcon,
                {
                  backgroundColor: deviceState === "offline"
                    ? "#382124"
                    : "#332B18",
                },
              ]}
            >
              {deviceState === "connecting"
                ? <ActivityIndicator size="small" color="#F2B84B" />
                : (
                  <Ionicons
                    name="cloud-offline-outline"
                    size={21}
                    color="#EF5350"
                  />
                )}
            </View>

            <View style={styles.connectionAlertContent}>
              <Text style={styles.connectionAlertTitle}>
                {deviceState === "connecting"
                  ? "Connecting to MaizeSense"
                  : "ESP32 not connected"}
              </Text>

              <Text style={styles.connectionAlertText}>
                {deviceState === "connecting"
                  ? "Checking whether your ESP32 is reachable on the local network."
                  : "We cannot receive current sensor readings. Check that the ESP32 is powered on and connected to the same Wi-Fi network."}
              </Text>

              {deviceState === "offline" && (
                <Pressable
                  onPress={handleRefresh}
                  style={({ pressed }) => [
                    styles.retryButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="refresh-outline" size={15} color="#FFFFFF" />

                  <Text style={styles.retryButtonText}>Try again</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* Overall condition */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Storage Condition</Text>

          {risk !== null && (
            <View
              style={[
                styles.liveBadge,
                {
                  backgroundColor: `${currentRisk?.color}18`,
                },
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  {
                    backgroundColor: currentRisk?.color,
                  },
                ]}
              />

              <Text
                style={[
                  styles.liveText,
                  {
                    color: currentRisk?.color,
                  },
                ]}
              >
                LIVE
              </Text>
            </View>
          )}
        </View>

        <View
          style={[
            styles.conditionCard,
            risk !== null
              ? {
                backgroundColor: currentRisk?.background,
                borderColor: currentRisk?.border,
              }
              : styles.conditionOfflineCard,
          ]}
        >
          <View style={styles.conditionTop}>
            <View style={styles.conditionMain}>
              <Text style={styles.conditionLabel}>CURRENT CONDITION</Text>

              <Text style={styles.conditionTitle}>
                {currentRisk?.label ?? "UNAVAILABLE"}
              </Text>
            </View>

            <View
              style={[
                styles.conditionIcon,
                {
                  backgroundColor: currentRisk?.color ?? "#697287",
                },
              ]}
            >
              <Ionicons
                name={currentRisk?.icon ?? "cloud-offline-outline"}
                size={30}
                color="#FFFFFF"
              />
            </View>
          </View>

          <Text style={styles.conditionDescription}>
            {currentRisk?.description ??
              "Current storage conditions cannot be evaluated because the ESP32 is not connected."}
          </Text>

          <View style={styles.updatedRow}>
            <Ionicons name="time-outline" size={14} color="#8B93A7" />

            <Text style={styles.updatedText}>
              {deviceState === "connected"
                ? formatLastUpdated(lastFetchedAt)
                : "Waiting for a current reading"}
            </Text>
          </View>
        </View>

        {/* Environmental conditions */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Environmental Conditions</Text>

            <Text style={styles.sectionSubtitle}>
              Temperature and relative humidity
            </Text>
          </View>
        </View>

        <View style={styles.sensorRow}>
          {/* Temperature */}
          <View
            style={[
              styles.sensorCard,
              {
                backgroundColor: temperatureColors.background,
                borderColor: temperatureColors.border,
              },
            ]}
          >
            <View
              style={[
                styles.sensorIcon,
                {
                  backgroundColor: temperatureColors.iconBackground,
                },
              ]}
            >
              <Ionicons
                name="thermometer-outline"
                size={24}
                color={temperatureColors.icon}
              />
            </View>

            <Text style={styles.sensorLabel}>Temperature</Text>

            <View style={styles.valueRow}>
              <Text style={styles.sensorValue}>
                {temperature !== null && deviceState === "connected"
                  ? temperature.toFixed(1)
                  : "--"}
              </Text>

              <Text style={styles.sensorUnit}>°C</Text>
            </View>

            <View style={styles.sensorStatus}>
              <View
                style={[
                  styles.smallStatusDot,
                  {
                    backgroundColor: temperatureColors.text,
                  },
                ]}
              />

              <Text
                style={[
                  styles.sensorStatusText,
                  {
                    color: temperatureColors.text,
                  },
                ]}
              >
                {temperatureColors.status}
              </Text>
            </View>
          </View>

          {/* Humidity */}
          <View
            style={[
              styles.sensorCard,
              {
                backgroundColor: humidityColors.background,
                borderColor: humidityColors.border,
              },
            ]}
          >
            <View
              style={[
                styles.sensorIcon,
                {
                  backgroundColor: humidityColors.iconBackground,
                },
              ]}
            >
              <Ionicons
                name="water-outline"
                size={24}
                color={humidityColors.icon}
              />
            </View>

            <Text style={styles.sensorLabel}>Relative Humidity</Text>

            <View style={styles.valueRow}>
              <Text style={styles.sensorValue}>
                {humidity !== null && deviceState === "connected"
                  ? humidity.toFixed(2)
                  : "--"}
              </Text>

              <Text style={styles.sensorUnit}>%</Text>
            </View>

            <View style={styles.sensorStatus}>
              <View
                style={[
                  styles.smallStatusDot,
                  {
                    backgroundColor: humidityColors.text,
                  },
                ]}
              />

              <Text
                style={[
                  styles.sensorStatusText,
                  {
                    color: humidityColors.text,
                  },
                ]}
              >
                {humidityColors.status}
              </Text>
            </View>
          </View>
        </View>

        {/* Risk level */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Risk Level</Text>

            <Text style={styles.sectionSubtitle}>
              Based on temperature and humidity
            </Text>
          </View>
        </View>

        <View style={styles.riskCard}>
          <View style={styles.riskHeader}>
            <View style={styles.riskHeaderText}>
              <Text style={styles.riskTitle}>Current Risk</Text>

              <Text
                style={[
                  styles.riskValue,
                  {
                    color: currentRisk?.color ?? "#697287",
                  },
                ]}
              >
                {currentRisk?.label ?? "UNAVAILABLE"}
              </Text>
            </View>

            <View
              style={[
                styles.riskCircle,
                {
                  backgroundColor: currentRisk?.color ?? "#697287",
                },
              ]}
            >
              <Ionicons
                name={currentRisk?.icon ?? "cloud-offline-outline"}
                size={24}
                color="#FFFFFF"
              />
            </View>
          </View>

          <View style={styles.riskBar}>
            {risk !== null && (
              <View
                style={[
                  styles.riskProgress,
                  risk === "safe" && styles.safeProgress,
                  risk === "warning" && styles.warningProgress,
                  risk === "danger" && styles.dangerProgress,
                ]}
              />
            )}
          </View>

          <View style={styles.riskScale}>
            <Text style={styles.safeText}>SAFE</Text>

            <Text style={styles.warningText}>WARNING</Text>

            <Text style={styles.dangerText}>HIGH RISK</Text>
          </View>
        </View>

        {/* Device information */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Device</Text>

            <Text style={styles.sectionSubtitle}>
              ESP32 controller and DHT22 sensor
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.infoCard,
            {
              borderColor: currentDevice.border,
            },
          ]}
        >
          <View
            style={[
              styles.infoIcon,
              {
                backgroundColor: currentDevice.background,
              },
            ]}
          >
            <Ionicons
              name="hardware-chip-outline"
              size={23}
              color={currentDevice.color}
            />
          </View>

          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>MaizeSense</Text>

            <Text style={styles.infoSubtitle}>ESP32 • DHT22</Text>

            <Text style={styles.infoHost} numberOfLines={1}>
              {deviceState === "connected"
                ? deviceIp
                : "Connection unavailable"}
            </Text>
          </View>

          <View
            style={[
              styles.connectedBadge,
              {
                backgroundColor: `${currentDevice.color}18`,
              },
            ]}
          >
            <View
              style={[
                styles.onlineDot,
                {
                  width: 6,
                  height: 6,
                  marginRight: 6,
                  backgroundColor: currentDevice.color,
                },
              ]}
            />

            <Text
              style={[
                styles.connectedText,
                {
                  color: currentDevice.color,
                },
              ]}
            >
              {deviceState === "connected"
                ? "Connected"
                : deviceState === "connecting"
                ? "Checking"
                : "Offline"}
            </Text>
          </View>
        </View>

        {/* Error information */}
        {(statusError || error) && deviceState === "offline" && (
          <View style={styles.errorRow}>
            <Ionicons
              name="information-circle-outline"
              size={15}
              color="#697287"
            />

            <Text style={styles.errorText}>
              Last connection attempt failed. The displayed sensor values are
              hidden until a fresh connection is established.
            </Text>
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Ionicons name="sync-outline" size={15} color="#697287" />

          <Text style={styles.footerText}>
            ESP32 status checked every 5 seconds
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#080C13",
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 40,
  },

  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },

  /* Header */

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 14,
    paddingBottom: 18,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#10251C",
    borderWidth: 1,
    borderColor: "#1D4D36",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  greeting: {
    color: "#FFFFFF",
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.6,
  },

  subtitle: {
    color: "#737D91",
    fontSize: 12,
    marginTop: 5,
  },

  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#141A25",
    borderWidth: 1,
    borderColor: "#222A38",
    alignItems: "center",
    justifyContent: "center",
  },

  /* Device status */

  WifiStatus: {
    minHeight: 44,
    borderRadius: 13,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 13,
    marginBottom: 14,
  },

  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 7,
  },

  onlineText: {
    fontSize: 11,
    fontWeight: "700",
  },

  statusDivider: {
    width: 1,
    height: 17,
    backgroundColor: "#303746",
    marginHorizontal: 12,
  },

  deviceIp: {
    color: "#8B93A7",
    fontSize: 11,
    marginLeft: 6,
    flex: 1,
  },

  deviceIpOffline: {
    color: "#697287",
  },

  /* Connection alert */

  connectionAlert: {
    flexDirection: "row",
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
  },

  offlineAlert: {
    backgroundColor: "#1B1215",
    borderColor: "#3E252A",
  },

  connectingAlert: {
    backgroundColor: "#1A170F",
    borderColor: "#3D331A",
  },

  connectionAlertIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },

  connectionAlertContent: {
    flex: 1,
  },

  connectionAlertTitle: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 4,
  },

  connectionAlertText: {
    color: "#8B93A7",
    fontSize: 11,
    lineHeight: 17,
  },

  retryButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#246BFD",
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 11,
  },

  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 5,
  },

  /* Sections */

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
    marginTop: 4,
  },

  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.2,
  },

  sectionSubtitle: {
    color: "#626C80",
    fontSize: 10,
    marginTop: 3,
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },

  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginRight: 5,
  },

  liveText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },

  /* Condition */

  conditionCard: {
    borderRadius: 20,
    padding: 19,
    marginBottom: 25,
    borderWidth: 1,
  },

  conditionOfflineCard: {
    backgroundColor: "#121721",
    borderColor: "#252C39",
  },

  conditionTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  conditionMain: {
    flex: 1,
  },

  conditionLabel: {
    color: "#858EA2",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
  },

  conditionTitle: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
    marginTop: 5,
    letterSpacing: -0.7,
  },

  conditionIcon: {
    width: 56,
    height: 56,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 15,
  },

  conditionDescription: {
    color: "#AAB3C3",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 16,
  },

  updatedRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
  },

  updatedText: {
    color: "#7A8497",
    fontSize: 10,
    marginLeft: 5,
  },

  /* Sensors */

  sensorRow: {
    flexDirection: "row",
    gap: 11,
    marginBottom: 25,
  },

  sensorCard: {
    flex: 1,
    minHeight: 181,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
  },

  sensorIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  sensorLabel: {
    color: "#858EA2",
    fontSize: 11,
    fontWeight: "500",
  },

  valueRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 6,
  },

  sensorValue: {
    color: "#FFFFFF",
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.7,
  },

  sensorUnit: {
    color: "#8B93A7",
    fontSize: 14,
    marginLeft: 4,
    marginBottom: 4,
  },

  sensorStatus: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 13,
  },

  smallStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },

  sensorStatusText: {
    fontSize: 10,
    fontWeight: "700",
  },

  /* Risk */

  riskCard: {
    backgroundColor: "#121721",
    borderRadius: 18,
    padding: 18,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "#222A38",
  },

  riskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  riskHeaderText: {
    flex: 1,
  },

  riskTitle: {
    color: "#858EA2",
    fontSize: 11,
  },

  riskValue: {
    fontSize: 21,
    fontWeight: "800",
    marginTop: 4,
  },

  riskCircle: {
    width: 47,
    height: 47,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },

  riskBar: {
    height: 8,
    backgroundColor: "#252C38",
    borderRadius: 5,
    overflow: "hidden",
    marginTop: 20,
  },

  riskProgress: {
    height: "100%",
    borderRadius: 5,
  },

  safeProgress: {
    width: "25%",
    backgroundColor: "#35D07F",
  },

  warningProgress: {
    width: "60%",
    backgroundColor: "#F2B84B",
  },

  dangerProgress: {
    width: "100%",
    backgroundColor: "#EF5350",
  },

  riskScale: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 9,
  },

  safeText: {
    color: "#35D07F",
    fontSize: 8,
    fontWeight: "800",
  },

  warningText: {
    color: "#F2B84B",
    fontSize: 8,
    fontWeight: "800",
  },

  dangerText: {
    color: "#EF5350",
    fontSize: 8,
    fontWeight: "800",
  },

  /* Device */

  infoCard: {
    backgroundColor: "#121721",
    borderRadius: 17,
    minHeight: 80,
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    borderWidth: 1,
  },

  infoIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },

  infoContent: {
    flex: 1,
    marginLeft: 11,
    marginRight: 8,
  },

  infoTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  infoSubtitle: {
    color: "#737C90",
    fontSize: 10,
    marginTop: 3,
  },

  infoHost: {
    color: "#596477",
    fontSize: 9,
    marginTop: 3,
  },

  connectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
  },

  connectedText: {
    fontSize: 9,
    fontWeight: "700",
  },

  /* Error */

  errorRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 12,
    paddingHorizontal: 3,
  },

  errorText: {
    flex: 1,
    color: "#596477",
    fontSize: 9,
    lineHeight: 14,
    marginLeft: 5,
  },

  /* Footer */

  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },

  footerText: {
    color: "#596477",
    fontSize: 10,
    marginLeft: 6,
  },
});

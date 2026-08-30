import { ConnectedNetworkCard } from "@/features/connected-networkcard";
import { getDeviceStatus } from "@/lib/api";
import { useEspHostnameStore } from "@/lib/stores/use-esp-hostname-store";
import type { ConnectionState, WifiStatus } from "@/lib/type";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Toast } from "toastify-react-native";

export default function WifiSetupScreen() {
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  /**
   * Connection state describes the actual device/network state.
   * It is NOT used as a loading state.
   */
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    "idle",
  );

  const [status, setStatus] = useState<WifiStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  /**
   * Each request owns its loading state.
   */
  const [isCheckingDevice, setIsCheckingDevice] = useState(false);
  const [isConnectingWifi, setIsConnectingWifi] = useState(false);
  const [isVerifyingConnection, setIsVerifyingConnection] = useState(false);

  const hostnameUrl = useEspHostnameStore((state) => state.url);

  /**
   * Whether the form should be disabled.
   *
   * We disable the form while configuring/verifying Wi-Fi,
   * but a simple device refresh can have its own loading state.
   */
  const isConfiguring = isConnectingWifi || isVerifyingConnection;

  /**
   * Verify that the ESP32 is reachable through the
   * MaizeSense access point.
   */
  const checkDevice = useCallback(async () => {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 3000);

    try {
      setIsCheckingDevice(true);
      setErrorMessage("");

      const result = await getDeviceStatus(hostnameUrl, controller.signal);

      setStatus(result);
      setConnectionState(result.wifi?.connected ? "connected" : "idle");
    } catch {
      setConnectionState("error");
      setErrorMessage(
        "MaizeSense could not be reached. Make sure your phone is connected to the ESP32 Wi-Fi network.",
      );
    } finally {
      clearTimeout(timeout);
      setIsCheckingDevice(false);
    }
  }, [hostnameUrl]);

  useEffect(() => {
    checkDevice();
  }, [checkDevice]);

  /**
   * Verify the ESP32 after it has connected to the router.
   *
   * This request has its own loading state.
   */
  const verifyConnection = useCallback(async () => {
    if (isVerifyingConnection) return;

    try {
      setIsVerifyingConnection(true);

      const response = await fetch(`${hostnameUrl}/api/status`);

      if (!response.ok) {
        throw new Error("ESP32 is not responding.");
      }

      const result: WifiStatus = await response.json();

      setStatus(result);

      if (result.wifi.connected) {
        setConnectionState("connected");
        setErrorMessage("");

        Toast.success("ESP connected to network");
      } else {
        setConnectionState("error");

        setErrorMessage(
          "The ESP32 could not connect to the selected Wi-Fi network.",
        );
      }
    } catch {
      setConnectionState("error");

      setErrorMessage(
        "The ESP32 could not be verified. It may have switched networks.",
      );
    } finally {
      setIsVerifyingConnection(false);
    }
  }, [hostnameUrl, isVerifyingConnection]);

  /**
   * Send Wi-Fi credentials to the ESP32.
   */
  const connectWifi = async () => {
    if (isConnectingWifi || isVerifyingConnection) {
      return;
    }

    if (!ssid.trim()) {
      setErrorMessage("Enter the Wi-Fi network name.");
      setConnectionState("error");
      return;
    }

    if (!password) {
      setErrorMessage("Enter the Wi-Fi password.");
      setConnectionState("error");
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 10_000);

    try {
      setIsConnectingWifi(true);
      setErrorMessage("");

      const response = await fetch(`${hostnameUrl}/api/wifi`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ssid: ssid.trim(),
          password,
        }),
      });

      if (!response.ok) {
        throw new Error("The ESP32 rejected the Wi-Fi configuration.");
      }

      /**
       * The ESP32 may disconnect from its AP while
       * switching to the configured Wi-Fi network.
       *
       * Give it some time before checking status.
       */
      await new Promise((resolve) => setTimeout(resolve, 3000));

      await verifyConnection();
    } catch (error) {
      /**
       * If the request timed out/aborted, the ESP may actually
       * have received the credentials and switched networks.
       *
       * Try verification before reporting failure.
       */
      if (controller.signal.aborted) {
        await verifyConnection();
        return;
      }

      setConnectionState("error");

      setErrorMessage(
        error instanceof Error ? error.message : "Failed to configure Wi-Fi.",
      );
    } finally {
      clearTimeout(timeout);
      setIsConnectingWifi(false);
    }
  };

  /**
   * Only use this for UI that needs to know whether the
   * configuration process is currently running.
   */
  const isConfiguringWifi = isConnectingWifi || isVerifyingConnection;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <View style={styles.brandRow}>
                <View style={styles.logo}>
                  <Ionicons name="leaf-outline" size={20} color="#FFFFFF" />
                </View>

                <Text style={styles.brand}>MaizeSense</Text>
              </View>

              <Text style={styles.subtitle}>
                Configure your storage monitor
              </Text>
            </View>
          </View>

          {/* ESP status */}
          <View style={styles.deviceCard}>
            <View style={styles.deviceIcon}>
              <Ionicons
                name="hardware-chip-outline"
                size={25}
                color="#FFFFFF"
              />
            </View>

            <View style={styles.deviceContent}>
              <Text style={styles.deviceName}>MaizeSense ESP32</Text>

              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.statusDot,
                    connectionState === "error"
                      ? styles.statusDotError
                      : styles.statusDotOnline,
                  ]}
                />

                <Text style={styles.statusText}>
                  {isCheckingDevice
                    ? "Checking device..."
                    : isConnectingWifi
                    ? "Configuring Wi-Fi..."
                    : isVerifyingConnection
                    ? "Verifying connection..."
                    : connectionState === "connected"
                    ? "Wi-Fi connected"
                    : connectionState === "error"
                    ? "Connection error"
                    : "Ready to configure"}
                </Text>
              </View>
            </View>

            {/* Refresh has its OWN loading state */}
            <Pressable
              style={styles.refreshButton}
              onPress={checkDevice}
              disabled={isCheckingDevice || isConfiguringWifi}
            >
              {isCheckingDevice
                ? <ActivityIndicator size="small" color="#B8C0D0" />
                : <Ionicons name="refresh-outline" size={20} color="#B8C0D0" />}
            </Pressable>
          </View>

          {/* Connection explanation */}
          <View style={styles.infoBanner}>
            <View style={styles.infoIcon}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color="#6EA8FF"
              />
            </View>

            <Text style={styles.infoText}>
              Connect your phone to the MaizeSense ESP32 access point before
              configuring the storage Wi-Fi network.
            </Text>
          </View>

          {/* Wi-Fi form */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Wi-Fi Network</Text>

            <Text style={styles.sectionDescription}>
              Enter the Wi-Fi network that the ESP32 should use to access your
              local network.
            </Text>
          </View>

          {/* SSID */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Network name</Text>

            <View style={styles.inputContainer}>
              <Ionicons name="wifi-outline" size={20} color="#737C90" />

              <TextInput
                value={ssid}
                onChangeText={setSsid}
                placeholder="Enter Wi-Fi name"
                placeholderTextColor="#555E70"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                editable={!isConfiguringWifi}
              />
            </View>
          </View>

          {/* Password */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Password</Text>

            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={19} color="#737C90" />

              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Enter Wi-Fi password"
                placeholderTextColor="#555E70"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                editable={!isConfiguringWifi}
              />

              <Pressable
                onPress={() => setShowPassword((value) => !value)}
                disabled={isConfiguringWifi}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#737C90"
                />
              </Pressable>
            </View>
          </View>

          {/* Error */}
          {errorMessage
            ? (
              <View style={styles.errorCard}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color="#EF5350"
                />

                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )
            : null}

          {/* Connect button */}
          <Pressable
            style={[
              styles.connectButton,
              isConfiguringWifi && styles.connectButtonDisabled,
            ]}
            onPress={connectWifi}
            disabled={isConfiguringWifi}
          >
            {isConnectingWifi || isVerifyingConnection
              ? <ActivityIndicator size="small" color="#FFFFFF" />
              : <Ionicons name="wifi-outline" size={21} color="#FFFFFF" />}

            <Text style={styles.connectButtonText}>
              {isConnectingWifi
                ? "Connecting..."
                : isVerifyingConnection
                ? "Verifying..."
                : "Connect ESP32 to Wi-Fi"}
            </Text>
          </Pressable>

          {/* Connected network */}
          {status && (
            <ConnectedNetworkCard
              status={status}
              onRefresh={verifyConnection}
              refreshing={isVerifyingConnection}
            />
          )}

          {/* Help */}
          <View style={styles.helpSection}>
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color="#697287"
            />

            <Text style={styles.helpText}>
              Your Wi-Fi credentials are sent directly to the MaizeSense ESP32.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  container: {
    flex: 1,
    backgroundColor: "#090D14",
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 45,
  },

  header: {
    marginBottom: 22,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  logo: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#246BFD",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  brand: {
    color: "#FFFFFF",
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.5,
  },

  subtitle: {
    color: "#737C90",
    fontSize: 13,
    marginTop: 7,
  },

  deviceCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111722",
    borderWidth: 1,
    borderColor: "#202838",
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
  },

  deviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#202A3A",
    alignItems: "center",
    justifyContent: "center",
  },

  deviceContent: {
    flex: 1,
    marginLeft: 12,
  },

  deviceName: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
  },

  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },

  statusDotOnline: {
    backgroundColor: "#35D07F",
  },

  statusDotError: {
    backgroundColor: "#EF5350",
  },

  statusText: {
    color: "#7E879A",
    fontSize: 11,
  },

  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#181F2C",
    alignItems: "center",
    justifyContent: "center",
  },

  infoBanner: {
    flexDirection: "row",
    backgroundColor: "#111B2B",
    borderWidth: 1,
    borderColor: "#203657",
    borderRadius: 15,
    padding: 13,
    marginBottom: 28,
  },

  infoIcon: {
    marginRight: 9,
  },

  infoText: {
    flex: 1,
    color: "#9BA8BD",
    fontSize: 12,
    lineHeight: 18,
  },

  section: {
    marginBottom: 17,
  },

  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "700",
  },

  sectionDescription: {
    color: "#737C90",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },

  inputGroup: {
    marginBottom: 16,
  },

  inputLabel: {
    color: "#AAB2C1",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 8,
  },

  inputContainer: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111722",
    borderWidth: 1,
    borderColor: "#252D3B",
    borderRadius: 15,
    paddingHorizontal: 15,
  },

  input: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 14,
    marginLeft: 10,
    paddingVertical: 0,
  },

  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#291719",
    borderWidth: 1,
    borderColor: "#51262B",
    borderRadius: 14,
    padding: 13,
    marginTop: 3,
    marginBottom: 16,
  },

  errorText: {
    flex: 1,
    color: "#F18B8B",
    fontSize: 12,
    lineHeight: 18,
    marginLeft: 9,
  },

  connectButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: "#246BFD",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },

  connectButtonDisabled: {
    opacity: 0.65,
  },

  connectButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    marginLeft: 9,
  },

  helpSection: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 25,
    paddingHorizontal: 15,
  },

  helpText: {
    color: "#697287",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    marginLeft: 7,
    flex: 1,
  },
});

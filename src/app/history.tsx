import { useSensorLogger } from "@/hooks/Usesensorlogger";
import {
  calculateRisk,
  METRIC_STATUS_CONFIG,
  RISK_COLORS,
  RISK_LABELS,
  type RiskLevel,
} from "@/lib/Risk";
import { useEspHostnameStore } from "@/lib/stores/use-esp-hostname-store";
import { dayBucketLabel, formatReadingTimestamp } from "@/lib/time";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type FilterOption = "all" | RiskLevel;

type HistoryRow = {
  id: string | number;
  temperature: number;
  humidity: number;
  recordedAt: number;
  risk: RiskLevel;
};

type HistorySection = {
  title: string;
  data: HistoryRow[];
};

const FILTERS: { key: FilterOption; label: string }[] = [
  { key: "all", label: "All" },
  { key: "safe", label: "Safe" },
  { key: "warning", label: "Warning" },
  { key: "danger", label: "High risk" },
];

export default function HistoryScreen() {
  const hostname = useEspHostnameStore((state) => state.hostname);

  const { history, dbReady, dbError, refetch, refreshHistory } =
    useSensorLogger(hostname);

  const [filter, setFilter] = useState<FilterOption>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const rows: HistoryRow[] = useMemo(
    () =>
      history.map((entry) => {
        const temperature = Number((entry.temperature_c ?? 0).toFixed(2));
        const humidity = Number((entry.humidity_percent ?? 0).toFixed(2));
        return {
          id: entry.id,
          temperature,
          humidity,
          recordedAt: entry.recorded_at_ms,
          risk: calculateRisk(temperature, humidity),
        };
      }),
    [history],
  );

  const filteredRows = useMemo(
    () => (filter === "all" ? rows : rows.filter((row) => row.risk === filter)),
    [rows, filter],
  );

  const sections: HistorySection[] = useMemo(() => {
    const buckets = new Map<string, HistoryRow[]>();
    for (const row of filteredRows) {
      const label = dayBucketLabel(row.recordedAt);
      const bucket = buckets.get(label);
      if (bucket) {
        bucket.push(row);
      } else {
        buckets.set(label, [row]);
      }
    }
    return Array.from(buckets.entries()).map(([title, data]) => ({
      title,
      data,
    }));
  }, [filteredRows]);

  const summary = useMemo(() => {
    if (rows.length === 0) return null;
    const avgTemp = rows.reduce((sum, r) => sum + r.temperature, 0) /
      rows.length;
    const avgHumidity = rows.reduce((sum, r) => sum + r.humidity, 0) /
      rows.length;
    const flagged = rows.filter((r) => r.risk !== "safe").length;
    return { avgTemp, avgHumidity, flagged, total: rows.length };
  }, [rows]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refetch(), refreshHistory()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>History</Text>
          <Text style={styles.subtitle}>Logged readings from MaizeSense</Text>
        </View>
      </View>

      {/* DB error banner */}
      {dbError && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={18} color="#EF5350" />
          <Text style={styles.errorBannerText}>
            Couldn&apos;t read the local log. Pull down to try again.
          </Text>
        </View>
      )}

      {/* Summary strip */}
      {summary && (
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Avg temp</Text>
            <Text style={styles.summaryValue}>
              {summary.avgTemp.toFixed(1)}°C
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Avg humidity</Text>
            <Text style={styles.summaryValue}>
              {summary.avgHumidity.toFixed(1)}%
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Flagged</Text>
            <Text style={styles.summaryValue}>
              {summary.flagged}/{summary.total}
            </Text>
          </View>
        </View>
      )}

      {/* Filter chips */}
      <View style={styles.filterRow}>
        {FILTERS.map((option) => {
          const isActive = filter === option.key;
          const accentColor = option.key === "all"
            ? "#8B93A7"
            : RISK_COLORS[option.key];
          return (
            <Pressable
              key={option.key}
              onPress={() => setFilter(option.key)}
              style={[
                styles.filterChip,
                isActive && {
                  borderColor: accentColor,
                  backgroundColor: `${accentColor}22`,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  isActive && { color: accentColor },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Body */}
      {!dbReady
        ? (
          <View style={styles.centerState}>
            <ActivityIndicator color="#246BFD" />
            <Text style={styles.centerStateText}>Opening local log…</Text>
          </View>
        )
        : filteredRows.length === 0
        ? (
          <View style={styles.centerState}>
            <Ionicons name="time-outline" size={30} color="#3A4256" />
            <Text style={styles.centerStateText}>
              {rows.length === 0
                ? "No readings logged yet"
                : "No readings match this filter"}
            </Text>
          </View>
        )
        : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.listContent}
            stickySectionHeadersEnabled={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor="#8B93A7"
              />
            }
            renderSectionHeader={({ section }) => (
              <Text style={styles.sectionHeaderText}>{section.title}</Text>
            )}
            renderItem={({ item }) => <HistoryRowCard row={item} />}
          />
        )}
    </SafeAreaView>
  );
}

function HistoryRowCard({ row }: { row: HistoryRow }) {
  const color = RISK_COLORS[row.risk];
  const tempConfig = METRIC_STATUS_CONFIG[
    row.temperature >= 35
      ? "high"
      : row.temperature >= 30
      ? "elevated"
      : "normal"
  ];
  const humidityConfig = METRIC_STATUS_CONFIG[
    row.humidity >= 70 ? "high" : row.humidity >= 65 ? "elevated" : "normal"
  ];

  return (
    <View style={styles.rowCard}>
      <View style={[styles.rowAccent, { backgroundColor: color }]} />
      <View style={styles.rowContent}>
        <View style={styles.rowTop}>
          <Text style={styles.rowTime}>
            {formatReadingTimestamp(row.recordedAt)}
          </Text>
          <View style={[styles.riskPill, { backgroundColor: `${color}22` }]}>
            <Text style={[styles.riskPillText, { color }]}>
              {RISK_LABELS[row.risk]}
            </Text>
          </View>
        </View>
        <View style={styles.rowMetrics}>
          <View style={styles.rowMetric}>
            <Ionicons
              name="thermometer-outline"
              size={15}
              color={tempConfig.color}
            />
            <Text style={styles.rowMetricText}>
              {row.temperature.toFixed(1)}°C
            </Text>
          </View>
          <View style={styles.rowMetric}>
            <Ionicons
              name="water-outline"
              size={15}
              color={humidityConfig.color}
            />
            <Text style={styles.rowMetricText}>{row.humidity.toFixed(1)}%</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B0F17",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 12,
  },
  greeting: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "700",
  },
  subtitle: {
    color: "#7E879A",
    fontSize: 14,
    marginTop: 3,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2B181B",
    borderWidth: 1,
    borderColor: "#653036",
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  errorBannerText: {
    color: "#E9A0A0",
    fontSize: 12,
    marginLeft: 8,
    flex: 1,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: "#131925",
    borderRadius: 14,
    padding: 12,
  },
  summaryLabel: {
    color: "#7E879A",
    fontSize: 11,
  },
  summaryValue: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
    marginTop: 4,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: "#242B38",
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterChipText: {
    color: "#8B93A7",
    fontSize: 12,
    fontWeight: "600",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  centerStateText: {
    color: "#697287",
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  sectionHeaderText: {
    color: "#8B93A7",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginTop: 16,
    marginBottom: 8,
  },
  rowCard: {
    flexDirection: "row",
    backgroundColor: "#131925",
    borderRadius: 14,
    marginBottom: 8,
    overflow: "hidden",
  },
  rowAccent: {
    width: 4,
  },
  rowContent: {
    flex: 1,
    padding: 12,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowTime: {
    color: "#B9C1D0",
    fontSize: 12,
    fontWeight: "600",
  },
  riskPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  riskPillText: {
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  rowMetrics: {
    flexDirection: "row",
    gap: 16,
    marginTop: 8,
  },
  rowMetric: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  rowMetricText: {
    color: "#D6DAE3",
    fontSize: 13,
    fontWeight: "600",
  },
});

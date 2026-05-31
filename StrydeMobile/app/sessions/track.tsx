import React, {useState, useEffect, useRef, useCallback} from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from "react-native";
import {useRouter} from "expo-router";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {sessionsApi} from "../../src/services/api";
import {WorkoutType} from "../../src/types";
import {COLORS, WORKOUT_TYPE_LABELS} from "../../src/constants";
import {Button} from "../../src/components/Button";
import {Input} from "../../src/components/Input";
import {RouteMap} from "../../src/components/RouteMap";
import type {RouteMapHandle} from "../../src/components/RouteMap";
import type {
  LocationObject,
  LocationOptions,
  LocationSubscription,
} from "expo-location";

// Workout types that support GPS tracking
const GPS_TYPES: WorkoutType[] = [
  WorkoutType.Running,
  WorkoutType.Cycling,
  WorkoutType.Walking,
  WorkoutType.Rowing,
];

interface GpsPoint {
  latitude: number;
  longitude: number;
  timestamp: number;
}

type Phase = "idle" | "active" | "paused" | "done";

/** Haversine distance in metres between two GPS points. */
function haversineMeters(a: GpsPoint, b: GpsPoint): number {
  const R = 6371000;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0)
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

function formatPace(meters: number, seconds: number): string {
  if (meters < 10 || seconds < 1) return "--:--";
  const secsPerKm = (seconds / meters) * 1000;
  const m = Math.floor(secsPerKm / 60);
  const s = Math.floor(secsPerKm % 60);
  return `${m}:${String(s).padStart(2, "0")} /km`;
}

const LOCATION_OPTIONS: LocationOptions = {
  accuracy: 3,
  distanceInterval: 5,
  timeInterval: 3000,
};

const getLocation = () =>
  require("expo-location") as typeof import("expo-location");

export default function TrackScreen() {
  const router = useRouter();
  const qc = useQueryClient();

  const [phase, setPhase] = useState<Phase>("idle");
  const [workoutType, setWorkoutType] = useState<WorkoutType>(
    WorkoutType.Running,
  );
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);

  const [points, setPoints] = useState<GpsPoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startTimeRef = useRef<Date | null>(null);

  // Summary form
  const [rpe, setRpe] = useState("");
  const [notes, setNotes] = useState("");
  const [sessionName, setSessionName] = useState("");

  const locationSub = useRef<LocationSubscription | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPointRef = useRef<GpsPoint | null>(null);
  const routeMapRef = useRef<RouteMapHandle>(null);

  useEffect(() => {
    getLocation()
      .requestForegroundPermissionsAsync()
      .then(({status}) => {
        setHasPermission(status === "granted");
      });
    return () => {
      locationSub.current?.remove();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopTracking = useCallback(() => {
    locationSub.current?.remove();
    locationSub.current = null;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    timerRef.current = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
  }, []);

  const onLocation = useCallback((loc: LocationObject) => {
    const point: GpsPoint = {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      timestamp: loc.timestamp,
    };
    setPoints((prev) => [...prev, point]);
    if (lastPointRef.current) {
      const d = haversineMeters(lastPointRef.current, point);
      if (d > 0.5) setDistanceMeters((prev) => prev + d);
    }
    lastPointRef.current = point;
  }, []);

  const beginLocationWatch = useCallback(async () => {
    locationSub.current = await getLocation().watchPositionAsync(
      LOCATION_OPTIONS,
      onLocation,
    );
  }, [onLocation]);

  const handleStart = async () => {
    if (!hasPermission) {
      const {status} = await getLocation().requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission required",
          "Location access is needed for GPS tracking.",
        );
        return;
      }
      setHasPermission(true);
    }
    startTimeRef.current = new Date();
    setPhase("active");
    startTimer();
    await beginLocationWatch();
  };

  const handlePause = () => {
    setPhase("paused");
    stopTracking();
  };

  const handleResume = async () => {
    setPhase("active");
    startTimer();
    await beginLocationWatch();
  };

  const handleFinish = () => {
    stopTracking();
    setPhase("done");
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const durationMins = Math.max(1, Math.round(elapsedSeconds / 60));
      const session = await sessionsApi.create({
        sessionName: sessionName || undefined,
        workoutType,
        startTime: (startTimeRef.current ?? new Date()).toISOString(),
        durationMinutes: durationMins,
        rpe: parseInt(rpe),
        notes: notes || undefined,
        distanceMeters:
          distanceMeters > 0 ? Math.round(distanceMeters) : undefined,
        routeJson: points.length > 1 ? JSON.stringify(points) : undefined,
      });
      return session;
    },
    onSuccess: ({id}) => {
      qc.invalidateQueries({queryKey: ["sessions"]});
      qc.invalidateQueries({queryKey: ["training-load"]});
      router.replace(`/sessions/${id}`);
    },
    onError: (e: any) => {
      const msg = e?.response?.data?.detail ?? "Failed to save session";
      Alert.alert("Error", msg);
    },
  });

  const handleRecenter = useCallback(async () => {
    try {
      const loc = await getLocation().getCurrentPositionAsync({
        accuracy: 3,
      });
      routeMapRef.current?.centerOn({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });
    } catch {
      /* permission already granted at this point; silently ignore */
    }
  }, []);

  const handleSave = () => {
    const rpeNum = parseInt(rpe);
    if (!rpe || rpeNum < 1 || rpeNum > 10) {
      Alert.alert("RPE required", "Please rate your effort from 1 to 10.");
      return;
    }
    mutation.mutate();
  };

  if (phase === "idle") {
    return (
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>Start Workout</Text>

        <Text style={styles.label}>Workout Type</Text>
        <View style={styles.typeGrid}>
          {GPS_TYPES.map((type) => (
            <TouchableOpacity
              key={type}
              style={[
                styles.typeChip,
                workoutType === type && styles.typeChipActive,
              ]}
              onPress={() => setWorkoutType(type)}
            >
              <Text
                style={[
                  styles.typeChipText,
                  workoutType === type && styles.typeChipTextActive,
                ]}
              >
                {WORKOUT_TYPE_LABELS[type]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.gpsRow}>
          <View
            style={[
              styles.gpsDot,
              {
                backgroundColor:
                  hasPermission === true
                    ? COLORS.success
                    : hasPermission === false
                      ? COLORS.danger
                      : COLORS.textMuted,
              },
            ]}
          />
          <Text style={styles.gpsText}>
            {hasPermission === null
              ? "Checking GPS..."
              : hasPermission
                ? "GPS Ready"
                : "GPS permission denied — tap Start to retry"}
          </Text>
        </View>

        <Button
          title="Start Tracking"
          onPress={handleStart}
          style={{marginTop: 24}}
        />
        <Button
          title="Log manually instead"
          onPress={() => router.replace("/sessions/create")}
          variant="ghost"
          style={{marginTop: 12}}
        />
      </ScrollView>
    );
  }

  if (phase === "active" || phase === "paused") {
    const lastPoint = points[points.length - 1] ?? null;
    return (
      <View style={{flex: 1, backgroundColor: COLORS.background}}>
        <RouteMap
          ref={routeMapRef}
          coordinates={points}
          currentPosition={lastPoint}
          interactive={false}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: 0,
          }}
          height={undefined}
        />
        <View style={styles.topGradient} pointerEvents="none" />
        <View style={styles.livePillWrap} pointerEvents="none">
          {phase === "active" ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.livePillText}>RECORDING</Text>
            </View>
          ) : (
            <View style={[styles.livePill, styles.pausedPill]}>
              <Text style={[styles.livePillText, {color: COLORS.warning}]}>
                PAUSED
              </Text>
            </View>
          )}
        </View>
        <View style={styles.mapControls}>
          <TouchableOpacity
            style={styles.mapCtrlBtn}
            onPress={() => routeMapRef.current?.zoomIn()}
          >
            <Text style={styles.mapCtrlText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.mapCtrlBtn}
            onPress={() => routeMapRef.current?.zoomOut()}
          >
            <Text style={styles.mapCtrlText}>−</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.mapCtrlBtn} onPress={handleRecenter}>
            <Text style={styles.mapCtrlText}>⊕</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.statsOverlay}>
          <View style={styles.statsOverlayInner}>
            <Text style={styles.statsWorkoutType}>
              {WORKOUT_TYPE_LABELS[workoutType]}
            </Text>
            <View style={styles.statsBig}>
              <BigStat
                label="Distance"
                value={formatDistance(distanceMeters)}
              />
              <BigStat
                label="Duration"
                value={formatDuration(elapsedSeconds)}
              />
              <BigStat
                label="Avg Pace"
                value={formatPace(distanceMeters, elapsedSeconds)}
              />
            </View>
          </View>
          <View style={styles.controls}>
            {phase === "active" ? (
              <TouchableOpacity
                style={[styles.controlBtn, styles.pauseBtn]}
                onPress={handlePause}
              >
                <Text style={styles.controlBtnText}>⏸ Pause</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.controlBtn, styles.resumeBtn]}
                onPress={handleResume}
              >
                <Text style={styles.controlBtnText}>▶ Resume</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.controlBtn, styles.stopBtn]}
              onPress={handleFinish}
            >
              <Text style={styles.controlBtnText}>⏹ Finish</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Workout Complete!</Text>
      <View style={styles.summaryRow}>
        <SummaryBox
          label="Distance"
          value={formatDistance(distanceMeters)}
          color={COLORS.primary}
        />
        <SummaryBox
          label="Duration"
          value={formatDuration(elapsedSeconds)}
          color={COLORS.success}
        />
        <SummaryBox
          label="Avg Pace"
          value={formatPace(distanceMeters, elapsedSeconds)}
          color={COLORS.warning}
        />
      </View>
      <Text style={styles.label}>RPE (1–10) *</Text>
      <View style={styles.rpeRow}>
        {Array.from({length: 10}, (_, i) => i + 1).map((n) => (
          <TouchableOpacity
            key={n}
            style={[styles.rpeChip, rpe === String(n) && styles.rpeChipActive]}
            onPress={() => setRpe(String(n))}
          >
            <Text
              style={[
                styles.rpeText,
                rpe === String(n) && styles.rpeTextActive,
              ]}
            >
              {n}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <Input
        label="Session Name (optional)"
        value={sessionName}
        onChangeText={setSessionName}
        placeholder={`${WORKOUT_TYPE_LABELS[workoutType]} — ${new Date().toLocaleDateString()}`}
      />
      <Input
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="How did it feel?"
        multiline
        numberOfLines={3}
        style={{height: 80, textAlignVertical: "top"}}
      />
      <Button
        title="Save Session"
        onPress={handleSave}
        loading={mutation.isPending}
        style={{marginTop: 16}}
      />
      <Button
        title="Discard"
        onPress={() =>
          router.canGoBack()
            ? router.back()
            : router.replace("/(tabs)/sessions/index")
        }
        variant="ghost"
        style={{marginTop: 8}}
      />
    </ScrollView>
  );
}

function BigStat({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.bigStatBox}>
      <Text style={styles.bigStatValue}>{value}</Text>
      <Text style={styles.bigStatLabel}>{label}</Text>
    </View>
  );
}

function SummaryBox({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={styles.summaryBox}>
      <Text style={[styles.summaryValue, {color}]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: COLORS.background},
  container: {padding: 16, paddingBottom: 48},
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: 20,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 8,
  },
  typeGrid: {flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20},
  typeChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  typeChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  typeChipText: {color: COLORS.textSecondary, fontSize: 14},
  typeChipTextActive: {color: "#fff", fontWeight: "600"},
  gpsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  gpsDot: {width: 8, height: 8, borderRadius: 4},
  gpsText: {color: COLORS.textSecondary, fontSize: 13},
  topGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 140,
    backgroundColor: "rgba(10,26,36,0.55)",
  },
  livePillWrap: {
    position: "absolute",
    top: 62,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 4,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(229,82,62,0.18)",
    borderWidth: 1,
    borderColor: "rgba(229,82,62,0.4)",
  },
  pausedPill: {
    backgroundColor: "rgba(244,169,59,0.15)",
    borderColor: "rgba(244,169,59,0.4)",
  },
  liveDot: {width: 7, height: 7, borderRadius: 999, backgroundColor: "#E5523E"},
  livePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FF8E7A",
    letterSpacing: 1.4,
  },
  mapControls: {
    position: "absolute",
    right: 14,
    bottom: 210,
    zIndex: 5,
    gap: 8,
  },
  mapCtrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "rgba(13,27,42,0.82)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  mapCtrlText: {color: "#fff", fontSize: 22, fontWeight: "700"},
  statsOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(13,27,42,0.88)",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 0,
  },
  statsOverlayInner: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    alignItems: "center",
  },
  statsWorkoutType: {
    fontSize: 12,
    color: COLORS.textMuted,
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  pausedLabel: {
    fontSize: 12,
    color: COLORS.warning,
    fontWeight: "700",
    letterSpacing: 2,
    marginBottom: 8,
  },
  statsBig: {width: "100%", flexDirection: "row", gap: 8, marginTop: 4},
  bigStatBox: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
  },
  bigStatValue: {fontSize: 22, fontWeight: "800", color: COLORS.textPrimary},
  bigStatLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  controls: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  controlBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  pauseBtn: {backgroundColor: "rgba(43,158,200,0.88)"},
  resumeBtn: {backgroundColor: "rgba(47,179,113,0.88)"},
  stopBtn: {backgroundColor: "rgba(229,82,62,0.88)"},
  controlBtnText: {color: "#fff", fontSize: 16, fontWeight: "700"},
  summaryRow: {flexDirection: "row", gap: 8, marginBottom: 20},
  summaryBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  summaryValue: {fontSize: 17, fontWeight: "700"},
  summaryLabel: {fontSize: 11, color: COLORS.textSecondary, marginTop: 4},
  rpeRow: {flexDirection: "row", gap: 5, marginBottom: 16},
  rpeChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  rpeChipActive: {backgroundColor: COLORS.primary, borderColor: COLORS.primary},
  rpeText: {color: COLORS.textSecondary, fontWeight: "600", fontSize: 12},
  rpeTextActive: {color: "#fff"},
});

import React, {useState, useRef, useEffect} from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import {useRouter, useLocalSearchParams} from "expo-router";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import { getDocumentAsync } from "expo-document-picker";
import {Paperclip, CheckCircle, AlertCircle} from "lucide-react-native";
import {sessionsApi, heartRateApi} from "../../src/services/api";
import {Input} from "../../src/components/Input";
import {Button} from "../../src/components/Button";
import {Card} from "../../src/components/Card";
import {RouteMap} from "../../src/components/RouteMap";
import type {LatLng} from "../../src/components/RouteMap";
import {useTheme} from "../../src/hooks/useTheme";
import {HrFields, hasHrErrors} from "../../src/components/HrFields";
import {WORKOUT_TYPE_LABELS, RADIUS} from "../../src/constants";
import {WorkoutType} from "../../src/types";
import type {ParsedActivityDto} from "../../src/types";

export default function CreateSessionScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const {colors} = useTheme();
  const {width} = useWindowDimensions();
  const isWide = width >= 768;
  const styles = React.useMemo(
    () => makeStyles(colors, isWide),
    [colors, isWide],
  );
  const {import: autoImport} = useLocalSearchParams<{import?: string}>();

  const [sessionName, setSessionName] = useState("");
  const [workoutType, setWorkoutType] = useState<WorkoutType>(
    WorkoutType.Running,
  );
  const [duration, setDuration] = useState("");
  const [rpe, setRpe] = useState("");
  const [notes, setNotes] = useState("");
  const [distanceM, setDistanceM] = useState("");

  const [showHr, setShowHr] = useState(true);
  const [hrAvg, setHrAvg] = useState("");
  const [hrPeak, setHrPeak] = useState("");
  const [hrMin, setHrMin] = useState("");
  const [hrAbove85, setHrAbove85] = useState("");
  const [hrSubmitted, setHrSubmitted] = useState(false);

  const [parsedFile, setParsedFile] = useState<ParsedActivityDto | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Web: hidden <input type="file"> — clicked programmatically
  const webInputRef = useRef<HTMLInputElement | null>(null);

  const hasHrData = showHr && hrAvg && hrPeak && hrMin;

  // Auto-trigger file picker when navigated here with ?import=1
  useEffect(() => {
    if (autoImport === "1") {
      // Small delay so the screen finishes mounting (especially web)
      const t = setTimeout(() => pickAndParseFile(), 300);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mutation = useMutation({
    mutationFn: async () => {
      const session = await sessionsApi.create({
        sessionName: sessionName || undefined,
        workoutType,
        startTime: new Date().toISOString(),
        durationMinutes: parseInt(duration),
        rpe: rpe ? parseInt(rpe) : 0,
        notes: notes || undefined,
        distanceMeters: distanceM ? parseFloat(distanceM) : undefined,
        routeJson: parsedFile?.routeJson ?? undefined,
      });

      if (hasHrData) {
        await heartRateApi.record({
          workoutSessionId: session.id,
          averageHeartRate: parseFloat(hrAvg),
          peakHeartRate: parseFloat(hrPeak),
          minHeartRate: parseFloat(hrMin),
          timeAbove85PercentHRmaxMinutes: parseFloat(hrAbove85) || 0,
        });
      }

      return session;
    },
    onSuccess: ({id}) => {
      qc.invalidateQueries({queryKey: ["sessions"]});
      qc.invalidateQueries({queryKey: ["sessions-recent"]});
      qc.invalidateQueries({queryKey: ["sessions-planned"]});
      qc.invalidateQueries({queryKey: ["training-load"]});
      qc.invalidateQueries({queryKey: ["workout-summary"]});
      qc.invalidateQueries({queryKey: ["athlete-readiness"]});
      router.replace(`/sessions/${id}`);
    },
    onError: (e: any) => {
      Alert.alert(
        "Error",
        e?.response?.data?.detail ?? "Failed to log session",
      );
    },
  });

  const uploadAndParse = async (blob: Blob, name: string) => {
    const ext = name.split(".").pop()?.toLowerCase();
    if (!["gpx", "tcx", "fit"].includes(ext ?? "")) {
      setParseError(
        `Unsupported file type ".${ext}". Allowed: .gpx, .tcx, .fit`,
      );
      return;
    }
    setFileName(name);
    setParsing(true);
    setParseError(null);
    try {
      const parsed = await sessionsApi.parseFile({name, blob});
      setParsedFile(parsed);
      prefillForm(parsed);
    } catch (e: any) {
      setParseError(
        e?.response?.data?.error ??
          "Could not parse the file. Check it is a valid GPX, TCX or FIT file.",
      );
    } finally {
      setParsing(false);
    }
  };

  const handleWebFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    uploadAndParse(file, file.name);
  };

  const pickAndParseFile = () => {
    setParseError(null);
    setParsedFile(null);

    if (Platform.OS === "web") {
      webInputRef.current?.click();
      return;
    }

    (async () => {
      try {
        const result = await getDocumentAsync({
          type: ["*/*"],
          copyToCacheDirectory: true,
          multiple: false,
        });
        if (result.canceled || !result.assets?.length) return;
        const asset = result.assets[0];
        const name = asset.name;
        const ext = name.split(".").pop()?.toLowerCase();
        if (!["gpx", "tcx", "fit"].includes(ext ?? "")) {
          setParseError(
            `Unsupported file type ".${ext}". Allowed: .gpx, .tcx, .fit`,
          );
          return;
        }
        setFileName(name);
        setParsing(true);
        try {
          const parsed = await sessionsApi.parseFile({
            uri: asset.uri,
            name,
            mimeType: asset.mimeType ?? undefined,
          });
          setParsedFile(parsed);
          prefillForm(parsed);
        } catch (e: any) {
          setParseError(
            e?.response?.data?.error ??
              "Could not parse the file. Check it is a valid GPX, TCX or FIT file.",
          );
        } finally {
          setParsing(false);
        }
      } catch (e: any) {
        setParseError(e?.message ?? "Could not open file picker.");
      }
    })();
  };

  const prefillForm = (p: ParsedActivityDto) => {
    setWorkoutType(p.workoutType as WorkoutType);
    setDuration(String(p.durationMinutes));
    if (p.distanceMeters) setDistanceM(p.distanceMeters.toFixed(0));
    if (p.avgHeartRate) {
      setShowHr(true);
      setHrAvg(p.avgHeartRate.toFixed(0));
      if (p.peakHeartRate) setHrPeak(p.peakHeartRate.toFixed(0));
      if (p.minHeartRate) setHrMin(p.minHeartRate.toFixed(0));
      if (p.timeAbove85Pct) setHrAbove85(p.timeAbove85Pct.toFixed(1));
    }
  };

  const handleCreate = () => {
    if (!duration) {
      Alert.alert("Validation", "Duration is required");
      return;
    }
    const durationNum = parseInt(duration);
    if (isNaN(durationNum) || durationNum <= 0) {
      Alert.alert("Validation", "Enter a valid duration in minutes");
      return;
    }

    const hasRpe = !!rpe;
    const allHrFilled = showHr && !!hrAvg && !!hrPeak && !!hrMin;

    // Must provide at least RPE or complete HR data
    if (!hasRpe && !allHrFilled) {
      setHrSubmitted(true);
      Alert.alert(
        "Nothing logged",
        showHr
          ? "Fill in Avg HR, Peak HR, and Min HR — or add an RPE rating."
          : "Enter an RPE rating (1–10) or open Heart Rate Data to log HR metrics.",
      );
      return;
    }

    // Validate RPE range if entered
    if (hasRpe) {
      const rpeNum = parseInt(rpe);
      if (rpeNum < 1 || rpeNum > 10) {
        Alert.alert("Validation", "RPE must be between 1 and 10");
        return;
      }
    }

    // Validate HR field values if HR section is active
    if (
      showHr &&
      (allHrFilled || hrAvg || hrPeak || hrMin) &&
      hasHrErrors(hrAvg, hrPeak, hrMin, hrAbove85, durationNum)
    ) {
      setHrSubmitted(true);
      return;
    }

    mutation.mutate();
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.outer}
      keyboardShouldPersistTaps="handled"
    >
      {/* Center wrapper — constrains width on desktop */}
      <View style={styles.inner}>
        {Platform.OS === "web" && (
          <input
            ref={webInputRef as any}
            type="file"
            accept=".gpx,.tcx,.fit"
            style={{display: "none"}}
            onChange={handleWebFileChange as any}
          />
        )}

        {/* ── Import button ─────────────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.importBtn, parsedFile && styles.importBtnSuccess]}
          onPress={pickAndParseFile}
          disabled={parsing}
          activeOpacity={0.75}
        >
          {parsing ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : parsedFile ? (
            <CheckCircle size={18} strokeWidth={2} color={colors.success} />
          ) : (
            <Paperclip size={18} strokeWidth={2} color={colors.primary} />
          )}
          <Text
            style={[
              styles.importBtnText,
              parsedFile && {color: colors.success},
            ]}
          >
            {parsing
              ? "Parsing file…"
              : parsedFile
                ? `Imported: ${fileName}`
                : "Import from file  (GPX · TCX · FIT)"}
          </Text>
        </TouchableOpacity>

        {parseError && (
          <View style={styles.parseErrorRow}>
            <AlertCircle size={14} strokeWidth={2} color={colors.danger} />
            <Text style={[styles.parseErrorText, {color: colors.danger}]}>
              {parseError}
            </Text>
          </View>
        )}

        {parsedFile && (
          <>
            <Card style={styles.parsedBanner}>
              <Text style={styles.parsedBannerTitle}>
                {parsedFile.format.toUpperCase()} file parsed — review &amp;
                edit below
              </Text>
              <View style={styles.parsedChips}>
                <PChip
                  label="Duration"
                  value={`${parsedFile.durationMinutes} min`}
                  colors={colors}
                />
                {parsedFile.distanceMeters != null && (
                  <PChip
                    label="Distance"
                    value={`${(parsedFile.distanceMeters / 1000).toFixed(2)} km`}
                    colors={colors}
                  />
                )}
                {parsedFile.avgHeartRate != null && (
                  <PChip
                    label="Avg HR"
                    value={`${Math.round(parsedFile.avgHeartRate)} bpm`}
                    colors={colors}
                  />
                )}
                {parsedFile.hasRoute && (
                  <PChip
                    label="Route"
                    value="GPS ✓"
                    colors={colors}
                    accent={colors.success}
                  />
                )}
              </View>
            </Card>

            {parsedFile.routeJson &&
              (() => {
                try {
                  const coords: LatLng[] = (
                    JSON.parse(parsedFile.routeJson) as {
                      latitude: number;
                      longitude: number;
                    }[]
                  ).map((p) => ({
                    latitude: p.latitude,
                    longitude: p.longitude,
                  }));
                  if (coords.length >= 2) {
                    return (
                      <RouteMap
                        coordinates={coords}
                        height={200}
                        interactive={false}
                        style={styles.routePreview}
                      />
                    );
                  }
                } catch {
                  /* ignore parse errors */
                }
                return null;
              })()}
          </>
        )}

        {/* ── Divider ───────────────────────────────────────────────────── */}
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerLabel}>
            {parsedFile ? "Review & complete" : "Fill in details"}
          </Text>
          <View style={styles.dividerLine} />
        </View>

        {/* ── Two-column form row ───────────────────────────────────────── */}
        <View style={styles.formRow}>
          {/* ── Left column: core session fields ────────────────────────── */}
          <Card style={styles.formCard}>
            <Text style={styles.cardHeading}>Session details</Text>

            <Input
              label="Session Name"
              value={sessionName}
              onChangeText={setSessionName}
              placeholder="e.g. Evening Run (optional)"
            />

            <Text style={styles.label}>Workout Type</Text>
            <View style={styles.typeGrid}>
              {Object.entries(WORKOUT_TYPE_LABELS).map(([key, label]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.typeChip,
                    workoutType === Number(key) && styles.typeChipActive,
                  ]}
                  onPress={() => setWorkoutType(Number(key) as WorkoutType)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      workoutType === Number(key) && styles.typeChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Duration + Distance side by side */}
            <View style={styles.twoInputRow}>
              <View style={styles.twoInputCol}>
                <Input
                  label="Duration (min) *"
                  value={duration}
                  onChangeText={setDuration}
                  keyboardType="numeric"
                  placeholder="45"
                />
              </View>
              <View style={styles.twoInputCol}>
                <Input
                  label="Distance (metres)"
                  value={distanceM}
                  onChangeText={setDistanceM}
                  keyboardType="numeric"
                  placeholder="5000"
                />
              </View>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                gap: 6,
                marginBottom: 8,
              }}
            >
              <Text style={[styles.label, {marginBottom: 0}]}>RPE (1–10)</Text>
              <Text style={{fontSize: 11, color: colors.textMuted}}>
                {showHr
                  ? "(optional if HR data provided)"
                  : "* required unless HR data added"}
              </Text>
            </View>
            <View style={styles.rpeRow}>
              {Array.from({length: 10}, (_, i) => i + 1).map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[
                    styles.rpeChip,
                    rpe === String(n) && styles.rpeChipActive,
                  ]}
                  onPress={() => {
                    setRpe(String(n));
                    setHrSubmitted(false);
                  }}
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
          </Card>

          {/* ── Right column: notes + HR ─────────────────────────────────── */}
          <Card style={styles.formCard}>
            <Text style={styles.cardHeading}>Notes &amp; heart rate</Text>

            <Input
              label="Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="How did it feel?"
              multiline
              numberOfLines={4}
              style={{height: 100, textAlignVertical: "top"}}
            />

            <TouchableOpacity
              style={styles.hrToggle}
              onPress={() => {
                setShowHr((p) => !p);
                setHrSubmitted(false);
              }}
            >
              <Text style={[styles.hrToggleText, {color: colors.primary}]}>
                {showHr
                  ? "▼ Heart Rate Data"
                  : "▶ Add Heart Rate Data (optional)"}
              </Text>
              {hasHrData && (
                <Text style={[styles.hrBadge, {color: colors.success}]}>
                  sRPE tracker will be calculated
                </Text>
              )}
            </TouchableOpacity>

            {showHr && (
              <View
                style={[styles.hrSection, {backgroundColor: colors.surfaceAlt}]}
              >
                <HrFields
                  hrAvg={hrAvg}
                  setHrAvg={setHrAvg}
                  hrPeak={hrPeak}
                  setHrPeak={setHrPeak}
                  hrMin={hrMin}
                  setHrMin={setHrMin}
                  hrAbove85={hrAbove85}
                  setHrAbove85={setHrAbove85}
                  sessionDuration={parseInt(duration) || 0}
                  submitted={hrSubmitted}
                />
              </View>
            )}
          </Card>
        </View>

        <Button
          title="Log Session"
          onPress={handleCreate}
          loading={mutation.isPending}
          style={{marginTop: 8}}
        />
      </View>
    </ScrollView>
  );
}

function PChip({
  label,
  value,
  colors,
  accent,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useTheme>["colors"];
  accent?: string;
}) {
  return (
    <View
      style={{
        backgroundColor: (accent ?? colors.primary) + "18",
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
    >
      <Text
        style={{
          fontSize: 9,
          color: colors.textMuted,
          fontWeight: "600",
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontSize: 13,
          color: accent ?? colors.primary,
          fontWeight: "700",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (
  colors: ReturnType<typeof useTheme>["colors"],
  isWide = false,
) =>
  StyleSheet.create({
    root: {flex: 1, backgroundColor: colors.background},
    outer: {flexGrow: 1, alignItems: isWide ? "center" : undefined},
    inner: {
      width: "100%",
      maxWidth: isWide ? 960 : undefined,
      padding: isWide ? 28 : 16,
      paddingBottom: 48,
    },

    // Import button
    importBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1.5,
      borderColor: colors.primary,
      borderStyle: "dashed",
      borderRadius: RADIUS.lg,
      padding: 14,
      marginBottom: 12,
    },
    importBtnSuccess: {
      borderColor: colors.success,
      borderStyle: "solid",
      backgroundColor: colors.success + "0D",
    },
    importBtnText: {
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
      color: colors.primary,
    },
    parseErrorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 10,
    },
    parseErrorText: {fontSize: 12, flex: 1},

    // Route preview map
    routePreview: {marginBottom: 12, borderRadius: 16},

    // Parsed banner
    parsedBanner: {marginBottom: 12},
    parsedBannerTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.textSecondary,
      marginBottom: 10,
    },
    parsedChips: {flexDirection: "row", flexWrap: "wrap", gap: 8},

    // Divider
    divider: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 20,
    },
    dividerLine: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    dividerLabel: {fontSize: 11, color: colors.textMuted, fontWeight: "600"},

    // Two-column form layout
    formRow: {
      flexDirection: isWide ? "row" : "column",
      gap: isWide ? 16 : 0,
      alignItems: isWide ? "flex-start" : undefined,
    },
    formCard: {
      flex: isWide ? 1 : undefined,
      marginBottom: isWide ? 0 : 16,
    },

    // Card heading
    cardHeading: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 14,
    },

    // Form fields
    label: {
      color: colors.textSecondary,
      fontSize: 13,
      marginBottom: 8,
      fontWeight: "500",
    },
    typeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 16,
    },
    typeChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    typeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    typeChipText: {color: colors.textSecondary, fontSize: 13},
    typeChipTextActive: {color: "#fff", fontWeight: "600"},

    // Duration + distance row (always side by side)
    twoInputRow: {flexDirection: "row", gap: 12},
    twoInputCol: {flex: 1},

    rpeRow: {flexDirection: "row", gap: 6, marginBottom: 16},
    rpeChip: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center",
    },
    rpeChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    rpeText: {color: colors.textSecondary, fontWeight: "600", fontSize: 13},
    rpeTextActive: {color: "#fff"},

    hrToggle: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      marginTop: 4,
    },
    hrToggleText: {fontSize: 14, fontWeight: "600"},
    hrBadge: {fontSize: 11},
    hrSection: {borderRadius: 10, padding: 12, marginBottom: 4},
  });

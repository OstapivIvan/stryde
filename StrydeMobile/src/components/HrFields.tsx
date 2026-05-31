import React from "react";
import {View, Text, StyleSheet} from "react-native";
import {Input} from "./Input";
import {useTheme} from "../hooks/useTheme";

export interface HrFieldsProps {
  hrAvg: string;
  setHrAvg: (v: string) => void;
  hrPeak: string;
  setHrPeak: (v: string) => void;
  hrMin: string;
  setHrMin: (v: string) => void;
  hrAbove85: string;
  setHrAbove85: (v: string) => void;
  sessionDuration: number;
  submitted: boolean;
}

export function HrFields({
  hrAvg,
  setHrAvg,
  hrPeak,
  setHrPeak,
  hrMin,
  setHrMin,
  hrAbove85,
  setHrAbove85,
  sessionDuration,
  submitted,
}: HrFieldsProps) {
  const {colors} = useTheme();
  const avg = parseFloat(hrAvg) || 0;
  const peak = parseFloat(hrPeak) || 0;
  const min = parseFloat(hrMin) || 0;
  const above85 = parseFloat(hrAbove85) || 0;

  const errAvg = submitted
    ? !hrAvg
      ? "Required"
      : avg < 30 || avg > 230
        ? "Must be 30–230 bpm"
        : hrMin && avg < min
          ? "Cannot be lower than Min HR"
          : hrPeak && avg > peak
            ? "Cannot be higher than Peak HR"
            : undefined
    : undefined;

  const errPeak = submitted
    ? !hrPeak
      ? "Required"
      : peak < 30 || peak > 230
        ? "Must be 30–230 bpm"
        : hrMin && peak < min
          ? "Must be ≥ Min HR"
          : undefined
    : undefined;

  const errMin = submitted
    ? !hrMin
      ? "Required"
      : min < 30 || min > 230
        ? "Must be 30–230 bpm"
        : undefined
    : undefined;

  const errAbove85 =
    submitted && hrAbove85 && sessionDuration > 0 && above85 > sessionDuration
      ? `Cannot exceed session duration (${sessionDuration} min)`
      : undefined;

  const warnAvg =
    hrAvg && !errAvg && avg > 190 ? "Very high — double-check" : undefined;
  const warnPeak =
    hrPeak && !errPeak && peak > 210 ? "Near physiological max" : undefined;
  const warnRange =
    hrAvg && hrPeak && hrMin && !errAvg && !errPeak && !errMin && peak - min < 5
      ? "Narrow range — possible entry error"
      : undefined;

  return (
    <>
      <View style={s.row}>
        <View style={s.half}>
          <Input
            label="Avg HR (bpm)"
            value={hrAvg}
            onChangeText={setHrAvg}
            keyboardType="numeric"
            placeholder="155"
            error={errAvg}
          />
          {!errAvg && warnAvg && (
            <Text style={[s.warn, {color: colors.warning}]}>⚠ {warnAvg}</Text>
          )}
        </View>
        <View style={s.half}>
          <Input
            label="Peak HR (bpm)"
            value={hrPeak}
            onChangeText={setHrPeak}
            keyboardType="numeric"
            placeholder="178"
            error={errPeak}
          />
          {!errPeak && warnPeak && (
            <Text style={[s.warn, {color: colors.warning}]}>⚠ {warnPeak}</Text>
          )}
        </View>
      </View>
      <View style={s.row}>
        <View style={s.half}>
          <Input
            label="Min HR (bpm)"
            value={hrMin}
            onChangeText={setHrMin}
            keyboardType="numeric"
            placeholder="120"
            error={errMin}
          />
          {!errMin && warnRange && (
            <Text style={[s.warn, {color: colors.warning}]}>⚠ {warnRange}</Text>
          )}
        </View>
        <View style={s.half}>
          <Input
            label="Time >85% HRmax (min)"
            value={hrAbove85}
            onChangeText={setHrAbove85}
            keyboardType="decimal-pad"
            placeholder="12"
            error={errAbove85}
          />
        </View>
      </View>
    </>
  );
}

export function hasHrErrors(
  hrAvg: string,
  hrPeak: string,
  hrMin: string,
  hrAbove85: string,
  sessionDuration: number,
): boolean {
  const avg = parseFloat(hrAvg) || 0;
  const peak = parseFloat(hrPeak) || 0;
  const min = parseFloat(hrMin) || 0;
  const above85 = parseFloat(hrAbove85) || 0;
  if (!hrAvg && !hrPeak && !hrMin) return false;
  return (
    (!!hrAvg && (avg < 30 || avg > 230)) ||
    (!!hrPeak && (peak < 30 || peak > 230)) ||
    (!!hrMin && (min < 30 || min > 230)) ||
    (!!hrAvg && !!hrMin && avg < min) ||
    (!!hrAvg && !!hrPeak && avg > peak) ||
    (!!hrPeak && !!hrMin && peak < min) ||
    (!!hrAbove85 && sessionDuration > 0 && above85 > sessionDuration)
  );
}

const s = StyleSheet.create({
  row: {flexDirection: "row", gap: 10},
  half: {flex: 1},
  warn: {fontSize: 11, marginTop: -10, marginBottom: 10},
});

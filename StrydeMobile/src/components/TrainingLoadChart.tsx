/**
 * TrainingLoadChart  — PMC-style split-band chart
 *
 *  ┌──────────────────────────────────┐
 *  │  ATL (orange) + CTL (blue) lines │  ← 62 % height
 *  ├──────────────────────────────────┤
 *  │  TSB bars  (green / red)         │  ← 33 % height
 *  └──────────────────────────────────┘
 *
 *  Pure React Native — no SVG library.
 *
 *  ⚠️  React Native does NOT support `transformOrigin`.
 *      Each line-segment is positioned by its MIDPOINT so that RN's
 *      default centre-based rotation gives the correct result.
 */
import React, {useMemo} from "react";
import {View, Text, StyleSheet, useWindowDimensions} from "react-native";
import {useTheme} from "../hooks/useTheme";
import type {DailyLoadSummaryDto} from "../types";

interface Props {
  data: DailyLoadSummaryDto[];
  height?: number;
}

function Polyline({
  points,
  color,
  strokeWidth = 2.5,
}: {
  points: {x: number; y: number}[];
  color: string;
  strokeWidth?: number;
}) {
  if (points.length < 2) return null;
  return (
    <>
      {points.slice(1).map((pt, i) => {
        const prev = points[i];
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.5) return null; // skip zero-length
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        const midX = (prev.x + pt.x) / 2;
        const midY = (prev.y + pt.y) / 2;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              // Centre the rect at the segment midpoint, THEN rotate
              left: midX - len / 2,
              top: midY - strokeWidth / 2,
              width: len,
              height: strokeWidth,
              backgroundColor: color,
              // Default RN rotation is around the rect centre → correct ✓
              transform: [{rotate: `${angle}deg`}],
            }}
          />
        );
      })}
    </>
  );
}

// Uses the same midpoint trick for each trapezoid column.
function FilledArea({
  points,
  color,
  baselineY,
}: {
  points: {x: number; y: number}[];
  color: string;
  baselineY: number;
}) {
  if (points.length < 2) return null;
  return (
    <>
      {points.slice(1).map((pt, i) => {
        const prev = points[i];
        // Draw a vertical rect from the average Y of the two points down to baseline
        const avgY = (prev.y + pt.y) / 2;
        const h = Math.max(baselineY - avgY, 0);
        const w = pt.x - prev.x;
        if (w <= 0 || h <= 0) return null;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: prev.x,
              top: avgY,
              width: w,
              height: h,
              backgroundColor: color,
            }}
          />
        );
      })}
    </>
  );
}

function EndDot({
  pt,
  color,
}: {
  pt: {x: number; y: number} | undefined;
  color: string;
}) {
  if (!pt) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: pt.x - 5,
        top: pt.y - 5,
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 2,
        borderColor: color,
        backgroundColor: "transparent",
      }}
    />
  );
}

function LegendLine({
  color,
  label,
  sub,
  tc,
}: {
  color: string;
  label: string;
  sub: string;
  tc: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendLineEl, {backgroundColor: color}]} />
      <Text style={{color: tc, fontSize: 12, fontWeight: "600"}}>{label}</Text>
      <Text style={{color: tc + "88", fontSize: 10}}> {sub}</Text>
    </View>
  );
}

function LegendBar({
  color,
  label,
  tc,
}: {
  color: string;
  label: string;
  tc: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={{flexDirection: "row", gap: 1}}>
        <View
          style={{
            width: 5,
            height: 12,
            backgroundColor: color,
            borderRadius: 1,
            opacity: 0.85,
          }}
        />
        <View
          style={{
            width: 5,
            height: 8,
            backgroundColor: "#E5523E",
            borderRadius: 1,
            opacity: 0.85,
            marginTop: 4,
          }}
        />
      </View>
      <Text style={{color: tc, fontSize: 12, fontWeight: "600", marginLeft: 2}}>
        {label}
      </Text>
      <Text style={{color: tc + "88", fontSize: 10}}> form</Text>
    </View>
  );
}

export function TrainingLoadChart({data, height = 230}: Props) {
  const {colors} = useTheme();
  const {width: screenW} = useWindowDimensions();

  const ATL_COLOR = colors.warning;
  const CTL_COLOR = colors.primary;
  const TSB_POS = "#2FB371";
  const TSB_NEG = "#E5523E";
  const GRID_COLOR = colors.border;

  // Chart geometry
  const Y_LABEL_W = 32;
  const RIGHT_GAP = 8;
  // On desktop the content column is capped at 800 px; use that as the ceiling
  // so the chart never overflows its Card on wide screens.
  const CONTENT_MAX = 800;
  const effectiveW = Math.min(screenW, CONTENT_MAX);
  // Subtract ScrollView padding (16×2) + Card padding (16×2) + label area
  const chartW = Math.max(effectiveW - 64 - Y_LABEL_W - RIGHT_GAP, 120);

  const LOAD_H = Math.floor(height * 0.6);
  const TSB_H = Math.floor(height * 0.32);
  const PAD = 10;

  const computed = useMemo(() => {
    if (data.length === 0) return null;

    const atl = data.map((d) => d.atl);
    const ctl = data.map((d) => d.ctl);
    const tsb = data.map((d) => d.tsb);

    const loadMax = Math.max(1, ...atl, ...ctl);
    const innerLoadH = LOAD_H - PAD * 2;
    const toLoadY = (v: number) => PAD + innerLoadH * (1 - v / loadMax);

    const tsbAbs = Math.max(1, ...tsb.map(Math.abs));
    const tsbRange = tsbAbs * 2;
    const innerTsbH = TSB_H - PAD * 2;
    const toTsbY = (v: number) =>
      PAD + innerTsbH * (1 - (v + tsbAbs) / tsbRange);
    const tsbZeroY = toTsbY(0);

    const xStep = chartW / Math.max(data.length - 1, 1);
    const atlPts = atl.map((v, i) => ({x: i * xStep, y: toLoadY(v)}));
    const ctlPts = ctl.map((v, i) => ({x: i * xStep, y: toLoadY(v)}));
    const baselineY = toLoadY(0); // bottom of load area

    const tickCount = 3;
    const yTicks = Array.from({length: tickCount + 1}, (_, k) => {
      const v = (loadMax / tickCount) * k;
      return {v: Math.round(v), y: toLoadY(v)};
    });

    const dates = data.map((d) => {
      const dt = new Date(d.date + "T00:00:00");
      return `${dt.getDate()}/${dt.getMonth() + 1}`;
    });
    const labelEvery = Math.max(1, Math.floor(data.length / 5));

    return {
      atl,
      ctl,
      tsb,
      atlPts,
      ctlPts,
      baselineY,
      xStep,
      tsbZeroY,
      toTsbY,
      yTicks,
      dates,
      labelEvery,
    };
  }, [data, chartW, LOAD_H, TSB_H, PAD]);

  if (!computed || data.length === 0) {
    return (
      <View style={[styles.empty, {height}]}>
        <Text style={{color: colors.textMuted, fontSize: 13}}>
          No load data in last 28 days
        </Text>
      </View>
    );
  }

  const {
    atl,
    ctl,
    tsb,
    atlPts,
    ctlPts,
    baselineY,
    xStep,
    tsbZeroY,
    toTsbY,
    yTicks,
    dates,
    labelEvery,
  } = computed;
  const barW = Math.max(xStep * 0.55, 2);

  return (
    <View style={styles.wrapper}>
      {/* ── Legend ──────────────────────────────────────────────────────── */}
      <View style={styles.legend}>
        <LegendLine
          color={ATL_COLOR}
          label="ATL"
          sub="7d"
          tc={colors.textSecondary}
        />
        <LegendLine
          color={CTL_COLOR}
          label="CTL"
          sub="28d"
          tc={colors.textSecondary}
        />
        <LegendBar color={TSB_POS} label="TSB" tc={colors.textSecondary} />
      </View>

      {/* ── ATL / CTL area ──────────────────────────────────────────────── */}
      <View
        style={{
          width: chartW + Y_LABEL_W,
          height: LOAD_H,
          position: "relative",
          overflow: "visible",
        }}
      >
        {/* Canvas (clipped) */}
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: chartW,
            height: LOAD_H,
            overflow: "hidden",
          }}
        >
          {/* Grid */}
          {yTicks.map((t) => (
            <View
              key={t.v}
              style={[styles.gridLine, {top: t.y, backgroundColor: GRID_COLOR}]}
            />
          ))}
          {/* CTL filled area — subtle tint */}
          <FilledArea
            points={ctlPts}
            color={CTL_COLOR + "18"}
            baselineY={baselineY}
          />
          {/* ATL filled area */}
          <FilledArea
            points={atlPts}
            color={ATL_COLOR + "14"}
            baselineY={baselineY}
          />
          {/* CTL line (thicker, more stable) */}
          <Polyline points={ctlPts} color={CTL_COLOR} strokeWidth={2.5} />
          {/* ATL line */}
          <Polyline points={atlPts} color={ATL_COLOR} strokeWidth={2} />
          {/* Current-day dots */}
          <EndDot pt={ctlPts[ctlPts.length - 1]} color={CTL_COLOR} />
          <EndDot pt={atlPts[atlPts.length - 1]} color={ATL_COLOR} />
        </View>

        {/* Y-axis labels — right of canvas, outside overflow:hidden */}
        {yTicks.map((t) => (
          <Text
            key={t.v}
            style={[
              styles.yLabel,
              {left: chartW + 4, top: t.y - 6, color: colors.textMuted},
            ]}
          >
            {t.v}
          </Text>
        ))}
      </View>

      {/* ── Divider ─────────────────────────────────────────────────────── */}
      <View style={[styles.divider, {borderColor: colors.border}]}>
        <Text
          style={[
            styles.dividerLabel,
            {color: colors.textMuted, backgroundColor: colors.background},
          ]}
        >
          TSB
        </Text>
      </View>

      {/* ── TSB bars ────────────────────────────────────────────────────── */}
      <View
        style={{
          width: chartW + Y_LABEL_W,
          height: TSB_H,
          position: "relative",
          overflow: "visible",
        }}
      >
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: chartW,
            height: TSB_H,
            overflow: "hidden",
          }}
        >
          {/* Zero line */}
          <View
            style={[
              styles.tsbZero,
              {top: tsbZeroY, backgroundColor: colors.borderLight},
            ]}
          />
          {/* Bars */}
          {tsb.map((v, i) => {
            const x = i * xStep;
            const y = toTsbY(v);
            const top = Math.min(y, tsbZeroY);
            const h = Math.max(Math.abs(y - tsbZeroY), 1.5);
            return (
              <View
                key={i}
                style={{
                  position: "absolute",
                  left: x - barW / 2 + xStep / 2,
                  top,
                  width: barW,
                  height: h,
                  backgroundColor: v >= 0 ? TSB_POS : TSB_NEG,
                  opacity: 0.85,
                  borderRadius: 1.5,
                }}
              />
            );
          })}
        </View>

        {/* ± labels */}
        <Text
          style={[
            styles.yLabel,
            {left: chartW + 4, top: PAD - 4, color: colors.textMuted},
          ]}
        >
          +
        </Text>
        <Text
          style={[
            styles.yLabel,
            {left: chartW + 4, top: TSB_H - PAD - 4, color: colors.textMuted},
          ]}
        >
          −
        </Text>
        <Text
          style={[
            styles.yLabel,
            {
              left: chartW + 4,
              top: tsbZeroY - 6,
              color: colors.borderLight,
              fontWeight: "700",
            },
          ]}
        >
          0
        </Text>
      </View>

      {/* ── Date axis ───────────────────────────────────────────────────── */}
      <View style={[styles.dateAxis, {width: chartW}]}>
        {dates.map((d, i) =>
          i % labelEvery === 0 ? (
            <Text key={i} style={[styles.dateLabel, {color: colors.textMuted}]}>
              {d}
            </Text>
          ) : null,
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {marginVertical: 4},
  empty: {alignItems: "center", justifyContent: "center"},
  legend: {
    flexDirection: "row",
    gap: 18,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  legendItem: {flexDirection: "row", alignItems: "center", gap: 4},
  legendLineEl: {width: 18, height: 3, borderRadius: 2},
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    opacity: 0.6,
  },
  tsbZero: {position: "absolute", left: 0, right: 0, height: 1.5},
  yLabel: {position: "absolute", fontSize: 9, fontWeight: "600"},
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  dividerLabel: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 6,
    marginTop: -8,
  },
  dateAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  dateLabel: {fontSize: 10, fontWeight: "500"},
});

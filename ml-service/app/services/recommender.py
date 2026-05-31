from __future__ import annotations

from app.schemas import (
    RecommendWorkoutRequest,
    RecommendWorkoutResponse,
    WorkoutRecommendation,
)

MODEL_VERSION = "1.3.0"

# Maximum achievable raw score across all bonus/penalty paths.
# Used to compute an absolute quality signal (prevents all-1.0 on bad-fit days).
# Breakdown: intensity_fit 1.0 + goal_type 0.20 + pref_intensity 0.15
#            + preference_boost 0.15 + acwr_recovery 0.08 + monotony_variety 0.30 ≈ 1.88
# Use 1.75 as a practical ceiling (variety + acwr bonuses rarely co-occur).
THEORETICAL_MAX: float = 1.75


# Workout type int → display name (mirrors .NET WorkoutType enum)
_TYPE_NAMES: dict[int, str] = {
    0: "Running",
    1: "Cycling",
    2: "Swimming",
    3: "Weight Training",
    4: "HIIT",
    5: "Yoga",
    6: "Walking",
    7: "Rowing",
    8: "CrossFit",
    9: "Other",
}

# Intensity ordering (ascending effort)
_INTENSITIES: list[str] = ["recovery", "easy", "moderate", "tempo", "interval", "threshold"]

# Per-type base duration targets (minutes) by intensity.
# Reflects real-world sport norms: Cycling sessions run longer, HIIT shorter, etc.
_TYPE_BASE_DURATION: dict[int, dict[str, int]] = {
    0: {"recovery": 25, "easy": 50, "moderate": 55, "tempo": 45, "interval": 40, "threshold": 35},  # Running
    1: {"recovery": 40, "easy": 75, "moderate": 80, "tempo": 65, "interval": 55, "threshold": 50},  # Cycling
    2: {"recovery": 25, "easy": 45, "moderate": 50, "tempo": 40, "interval": 35, "threshold": 30},  # Swimming
    3: {"recovery": 30, "easy": 50, "moderate": 60, "tempo": 55, "interval": 50, "threshold": 45},  # Weight Training
    4: {"recovery": 15, "easy": 25, "moderate": 30, "tempo": 25, "interval": 25, "threshold": 25},  # HIIT
    5: {"recovery": 30, "easy": 45, "moderate": 60, "tempo": 50, "interval": 45, "threshold": 40},  # Yoga
    6: {"recovery": 30, "easy": 45, "moderate": 55, "tempo": 50, "interval": 45, "threshold": 35},  # Walking
    7: {"recovery": 25, "easy": 45, "moderate": 55, "tempo": 45, "interval": 40, "threshold": 35},  # Rowing
    8: {"recovery": 20, "easy": 30, "moderate": 40, "tempo": 35, "interval": 35, "threshold": 30},  # CrossFit
    9: {"recovery": 30, "easy": 45, "moderate": 55, "tempo": 45, "interval": 40, "threshold": 35},  # Other
}

# RPE ranges by intensity
_RPE_BY_INTENSITY: dict[str, tuple[int, int]] = {
    "recovery": (1, 3),
    "easy":     (3, 5),
    "moderate": (5, 6),
    "tempo":    (6, 7),
    "interval": (7, 8),
    "threshold":(8, 9),
}

# Goal → preferred intensities (used for bonus AND mismatch penalty)
_GOAL_INTENSITIES: dict[str, list[str]] = {
    "base_fitness": ["easy", "moderate"],
    "endurance":    ["moderate", "tempo", "easy"],
    "strength":     ["moderate", "interval"],
    "performance":  ["tempo", "interval", "threshold"],
    "recovery":     ["recovery", "easy"],
}

# Goal → preferred workout types
_GOAL_TYPES: dict[str, list[int]] = {
    "base_fitness": [0, 1, 6, 3, 5],
    "endurance":    [0, 1, 2, 7],
    "strength":     [3, 8, 4],
    "performance":  [0, 1, 4, 8],
    "recovery":     [5, 6, 2],
}

# Hard ceiling on intensity per workout type
_TYPE_MAX_INTENSITY: dict[int, str] = {
    5: "moderate",  # Yoga    — power yoga ≤ moderate
    6: "easy",      # Walking — brisk walk ≤ easy
    9: "moderate",  # Other   — conservative cap
}

# High-impact types: penalised when injury_risk is elevated
_HIGH_IMPACT_TYPES: frozenset[int] = frozenset({0, 4, 8})  # Running, HIIT, CrossFit

# Hard intensities that trigger alternation penalty
_HARD_INTENSITIES: frozenset[str] = frozenset({"interval", "threshold"})


#  Intensity cap helpers 

def _acwr_max_intensity(acwr: float) -> str:
    """Cap intensity based on ACWR (Gabbett 2016 safe zone 0.8–1.3)."""
    if acwr > 1.5:
        return "easy"
    if acwr > 1.3:
        return "moderate"
    if acwr < 0.8:
        return "moderate"   # undertrained — prevent rapid load spike (Gabbett 2016)
    return "threshold"       # safe zone: no extra cap


def _readiness_to_max_intensity(readiness: float, fatigue: float) -> str:
    if readiness < 30 or fatigue > 75:
        return "recovery"
    if readiness < 50 or fatigue > 60:
        return "easy"
    if readiness < 65 or fatigue > 45:
        return "moderate"
    if readiness < 80:
        return "tempo"
    return "threshold"


def _effective_max_intensity(readiness: float, fatigue: float, acwr: float) -> str:
    """Most restrictive cap from readiness, fatigue, and ACWR."""
    readiness_cap = _readiness_to_max_intensity(readiness, fatigue)
    acwr_cap = _acwr_max_intensity(acwr)
    return _INTENSITIES[min(_INTENSITIES.index(readiness_cap), _INTENSITIES.index(acwr_cap))]


def _type_intensity_cap(wtype: int) -> str:
    """Hard per-type intensity ceiling."""
    return _TYPE_MAX_INTENSITY.get(wtype, "threshold")


#  Scoring helpers 

def _intensity_score(intensity: str, max_intensity: str) -> float:
    """
    Base fit score [0, 1] for how well this intensity fits the readiness cap.
    Intensities above the cap score 0. Exact match = 1.0; each step below = −0.18.
    """
    max_idx = _INTENSITIES.index(max_intensity)
    this_idx = _INTENSITIES.index(intensity)
    if this_idx > max_idx:
        return 0.0
    gap = max_idx - this_idx
    return max(0.0, 1.0 - gap * 0.18)


def _preference_boost(wtype: int, preferred: list[int], recent: list[int]) -> float:
    boost = 0.0
    if wtype in preferred:
        rank = preferred.index(wtype)
        boost += 0.15 * (1.0 - rank / max(len(preferred), 1))
    if wtype in recent:
        boost -= 0.10  
    return boost


def _context_duration(
    base: int,
    sessions_7d: int,
    fatigue: float,
    acwr: float,
    hist_avg: float | None = None,
) -> int:
    """
    Scale a type/intensity base duration by training context.
    When hist_avg (athlete's 30-day avg for this type) is available,
    blend it 60 % history / 40 % base for a personalised suggestion.
    """
    if hist_avg is not None and hist_avg > 0:
        base = int(base * 0.40 + hist_avg * 0.60)

    scale = 1.0
    if sessions_7d >= 6:
        scale -= 0.20
    elif sessions_7d >= 4:
        scale -= 0.10
    if fatigue > 65:
        scale -= 0.15
    elif fatigue < 30:
        scale += 0.10
    if acwr > 1.5:
        scale -= 0.20
    elif acwr > 1.3:
        scale -= 0.10
    elif acwr < 0.8:
        scale -= 0.10
    duration = int(base * max(0.5, min(1.3, scale)))
    return max(15, duration)


def _adjusted_rpe(
    intensity: str,
    wtype: int,
    avg_rpe_hist: dict[int, float],
) -> tuple[int, int]:
    """
    Shift the suggested RPE range ±1 when the athlete's historical average
    for this workout type consistently falls outside the intensity's expected band.
    """
    base_min, base_max = _RPE_BY_INTENSITY[intensity]
    hist = avg_rpe_hist.get(wtype)
    if hist is None:
        return (base_min, base_max)
    if hist > base_max + 1.0:
        # Athlete works harder than expected for this type → raise suggestion
        return (min(base_min + 1, 9), min(base_max + 1, 10))
    if hist <= base_min - 1.0:
        # Athlete works lighter than expected → lower suggestion
        return (max(base_min - 1, 1), max(base_max - 1, 2))
    return (base_min, base_max)



_TYPE_RECOVERY_TIPS: dict[int, str] = {
    0: "An easy jog keeps your legs moving without accumulating fatigue.",
    1: "Low-cadence cycling maintains circulation and flushes metabolic waste.",
    2: "Swimming reduces joint load while promoting active recovery.",
    3: "Light mobility or bodyweight work maintains neuromuscular activation.",
    4: "A gentle circuit at minimal intensity keeps the nervous system primed.",
    5: "Yoga promotes parasympathetic recovery and reduces cortisol.",
    6: "A slow walk is the safest way to stay active while your body repairs.",
    7: "Easy rowing at low stroke rate improves blood flow with minimal stress.",
    8: "A low-intensity flow focuses on movement quality, not load.",
    9: "Active stretching and foam rolling counts as recovery work.",
}

_TYPE_HIGH_READINESS_TIPS: dict[int, str] = {
    0: "Your aerobic system is primed — push the pace or extend the distance.",
    1: "High readiness is ideal for a sustained power effort on the bike.",
    2: "Pool feel and coordination are best when you're well-rested.",
    3: "Your CNS is fresh — lift heavy and chase strength gains.",
    4: "Your explosive capacity is at its peak — attack those intervals.",
    5: "Deep stretching and breathwork are more effective when stress is low.",
    6: "A purposeful walk with pace or elevation targets adds aerobic stimulus.",
    7: "Rowing power output is highest when you're fully recovered.",
    8: "Complex movements are safer and more effective at high readiness.",
    9: "Explore a new training modality while your energy reserves are full.",
}

_TYPE_MODERATE_TIPS: dict[int, str] = {
    0: "A controlled tempo run reinforces your aerobic threshold.",
    1: "Steady-state cycling at zone 2–3 builds mitochondrial density.",
    2: "Technique-focused swim sets pay dividends at any fitness level.",
    3: "Moderate-load compound lifts drive hypertrophy without over-stressing recovery.",
    4: "A 1:1 work-to-rest ratio keeps intensity manageable but effective.",
    5: "A dynamic flow class balances flexibility, strength and mindfulness.",
    6: "A brisk walk with elevation or pace targets adds meaningful aerobic stimulus.",
    7: "Consistent stroke mechanics at moderate effort improves efficiency.",
    8: "Scaled WODs provide metabolic conditioning without excessive load.",
    9: "A cross-training session targets movement patterns you may be neglecting.",
}


def _build_reason(
    wtype: int,
    intensity: str,
    readiness: float,
    goal: str,
    tsb: float,
    fatigue: float,
    acwr: float,
) -> str:
    """
    Per-card reason — describes WHY this specific type + intensity fits today.
    Context signals (monotony, alternation, injury risk) live in overall_advice only
    so they don't repeat across every card.
    """
    type_name = _TYPE_NAMES.get(wtype, "workout")
    goal_label = goal.replace("_", " ")

    if acwr > 1.5:
        tip = _TYPE_RECOVERY_TIPS.get(wtype, f"Keep {type_name} easy.")
        return (
            f"ACWR={acwr:.2f} — load spike detected. {tip} "
            "Staying consistent at low intensity reduces injury risk."
        )

    if acwr < 0.8:
        tip = _TYPE_MODERATE_TIPS.get(wtype, f"{type_name} at {intensity} is a solid choice.")
        return (
            f"{tip} "
            "Build back gradually to avoid a sharp load spike."
        )

    if intensity in ("recovery", "easy"):
        if fatigue > 65:
            tip = _TYPE_RECOVERY_TIPS.get(wtype, f"{type_name} at {intensity} supports recovery.")
            return (
                f"Fatigue is elevated ({fatigue:.0f}/100). {tip} "
                f"TSB={tsb:.0f} — short, gentle work today preserves tomorrow's quality."
            )
        tip = _TYPE_RECOVERY_TIPS.get(wtype, f"Light {type_name} accelerates recovery.")
        return (
            f"TSB={tsb:.0f} — some residual fatigue present. {tip} "
            f"Target RPE {_RPE_BY_INTENSITY[intensity][0]}–{_RPE_BY_INTENSITY[intensity][1]}."
        )

    if intensity in ("threshold", "interval"):
        tip = _TYPE_HIGH_READINESS_TIPS.get(wtype, "Quality is high — go for it.")
        return (
            f"{tip} "
            f"Readiness {readiness:.0f}/100, TSB={tsb:.0f}. "
            f"Matches your {goal_label} goal."
        )

    # moderate / tempo
    tip = _TYPE_MODERATE_TIPS.get(wtype, f"{type_name} at {intensity} is a solid aerobic stimulus.")
    return (
        f"{tip} "
        f"Readiness {readiness:.0f}/100 supports a productive {intensity} effort."
    )



class WorkoutRecommender:
    """Readiness-aware recommendation engine — v1.3.0."""

    def __init__(self) -> None:
        self._version = MODEL_VERSION

    def load(self) -> None:
        pass  # pure rule-based — nothing to load

    def recommend(self, req: RecommendWorkoutRequest) -> RecommendWorkoutResponse:  # noqa: C901
        readiness   = req.readiness_score
        fatigue     = req.fatigue_level
        tsb         = req.tsb
        goal        = req.athlete_goal
        sessions_7d = req.sessions_last_7d
        acwr        = float(req.acwr) if req.acwr is not None else 1.0
        acwr        = min(acwr, 3.0)

        # Extended context (v1.3.0)
        injury_risk           = float(req.injury_risk) if req.injury_risk is not None else None
        yesterday_intensity   = req.yesterday_intensity
        yesterday_wtype       = req.yesterday_workout_type
        sessions_per_type_7d  = {int(k): v for k, v in (req.sessions_per_type_7d or {}).items()}
        avg_duration_per_type = {int(k): v for k, v in (req.avg_duration_per_type or {}).items()}
        avg_rpe_per_type      = {int(k): v for k, v in (req.avg_rpe_per_type or {}).items()}

        yesterday_was_hard = yesterday_intensity in _HARD_INTENSITIES

        days_since_last = req.days_since_last_session

        # ── Monotony: find dominant type if any
        dominant_type: int | None = None
        if sessions_per_type_7d:
            total_7d = sum(sessions_per_type_7d.values())
            if total_7d >= 3:
                dom = max(sessions_per_type_7d, key=lambda k: sessions_per_type_7d[k])
                if sessions_per_type_7d[dom] / total_7d > 0.70:
                    dominant_type = dom

        # ── Return-to-training path: long inactivity overrides rest gate
        # TSB/ATL signals are unreliable after 2+ weeks off — athlete is deconditioned,
        # not fatigued. Recommending rest would make the problem worse.
        if days_since_last >= 14:
            weeks = days_since_last // 7
            return_advice = (
                f"You haven't trained in {weeks} week{'s' if weeks != 1 else ''}. "
                "Ease back in with low-intensity sessions to rebuild your base safely."
            )
            return_options = [
                (6, "Walking",  "easy", 30, (2, 3),
                 "A brisk walk is the safest first step after a break — zero impact, good blood flow."),
                (0, "Running",  "easy", 25, (3, 4),
                 "Easy jog to test the legs. Keep HR below 70 % HRmax and stop if anything feels off."),
                (5, "Yoga",     "recovery", 30, (1, 2),
                 "Mobility and breathwork restore range of motion lost during inactivity."),
                (1, "Cycling",  "easy", 35, (3, 4),
                 "Low-impact aerobic work — ideal for reintroducing cardiovascular stress gradually."),
            ]
            return RecommendWorkoutResponse(
                user_id=req.user_id,
                recommendations=[
                    WorkoutRecommendation(
                        rank=i + 1,
                        workout_type=wt,
                        workout_type_name=wname,
                        intensity=intens,
                        suggested_duration_minutes=dur,
                        suggested_rpe_range=rpe,
                        reason=reason,
                        score=round(1.0 - i * 0.08, 3),
                    )
                    for i, (wt, wname, intens, dur, rpe, reason) in enumerate(return_options)
                ],
                overall_advice=return_advice,
                should_rest=False,
                model_version=self._version,
            )

        # ── Mandatory rest gate
        should_rest = (readiness < 20 or fatigue > 85 or tsb < -40 or acwr > 2.0)
        if should_rest:
            if acwr > 2.0:
                rest_reason = (
                    f"ACWR={acwr:.2f} is severely elevated. "
                    "Complete rest is the safest choice to prevent overuse injury."
                )
            else:
                rest_reason = (
                    f"Critical fatigue or stress balance (TSB={tsb:.0f}). "
                    "Complete rest or gentle mobility work only."
                )
            rest_options = [
                (5, "Yoga",     "recovery", 20, (1, 2),
                 f"Yoga and breathwork activate the parasympathetic system. {rest_reason}"),
                (6, "Walking",  "recovery", 25, (1, 2),
                 "A slow 20–25 min walk increases blood flow without adding training stress."),
                (2, "Swimming", "recovery", 20, (1, 2),
                 "Water buoyancy reduces gravitational load — ideal for decompressing after hard blocks."),
                (0, "Running",  "recovery", 20, (1, 2),
                 "If you must move, a very easy jog (RPE 1–2) is acceptable. Keep HR below 65 % HRmax."),
            ]
            return RecommendWorkoutResponse(
                user_id=req.user_id,
                recommendations=[
                    WorkoutRecommendation(
                        rank=i + 1,
                        workout_type=wt,
                        workout_type_name=wname,
                        intensity=intens,
                        suggested_duration_minutes=dur,
                        suggested_rpe_range=rpe,
                        reason=reason,
                        score=round(1.0 - i * 0.08, 3),
                    )
                    for i, (wt, wname, intens, dur, rpe, reason) in enumerate(rest_options)
                ],
                overall_advice="Your body is signalling significant stress. Rest is the best training you can do today.",
                should_rest=True,
                model_version=self._version,
            )

        #  Candidate generation 
        max_intensity    = _effective_max_intensity(readiness, fatigue, acwr)
        goal_types       = _GOAL_TYPES.get(goal, list(range(9)))
        preferred        = req.preferred_workout_types or goal_types
        recent           = req.recent_workout_types or []
        pref_intensities = _GOAL_INTENSITIES.get(goal, ["moderate"])

        # (wtype, intensity, raw_score)
        candidates: list[tuple[int, str, float]] = []

        for wtype in range(10):
            #  Injury risk: block high-impact types entirely at high risk 
            if injury_risk is not None and injury_risk > 0.7 and wtype in _HIGH_IMPACT_TYPES:
                continue  # skip Running/HIIT/CrossFit when injury risk is high

            injury_type_cap = "threshold"  # no restriction by default
            if injury_risk is not None:
                if injury_risk > 0.5 and wtype in _HIGH_IMPACT_TYPES:
                    injury_type_cap = "moderate"

            # Apply all per-type intensity ceilings (most restrictive wins)
            type_cap = _type_intensity_cap(wtype)
            effective_cap = _INTENSITIES[min(
                _INTENSITIES.index(max_intensity),
                _INTENSITIES.index(type_cap),
                _INTENSITIES.index(injury_type_cap),
            )]

            for intensity in _INTENSITIES:
                raw = _intensity_score(intensity, effective_cap)
                if raw == 0.0:
                    continue

                #  Goal alignment 
                if wtype in goal_types:
                    raw += 0.20

                #  Preferred intensity bonus / mismatch penalty 
                if intensity in pref_intensities:
                    raw += 0.15
                else:
                    raw -= 0.25

                #  User preference / recency diversity 
                raw += _preference_boost(wtype, preferred, recent)

                #  Hard/easy alternation: penalise back-to-back hard sessions 
                if yesterday_was_hard:
                    if intensity in _HARD_INTENSITIES:
                        raw -= 0.35  # strong penalty
                    elif intensity == "tempo":
                        raw -= 0.15  # moderate penalty

                #  Same-type-as-yesterday: extra variety nudge 
                if yesterday_wtype is not None and wtype == yesterday_wtype:
                    raw -= 0.20  # stacks with the −0.10 recency nudge above

                #  Fatigue penalty for demanding intensities 
                if fatigue > 50 and intensity in _HARD_INTENSITIES:
                    raw -= 0.12

                #  ACWR recovery bonus for recovery-type workouts 
                if acwr > 1.3 and wtype in _GOAL_TYPES["recovery"]:
                    raw += 0.08

                #  Injury risk: score penalty (not just cap) 
                if injury_risk is not None and injury_risk > 0.5 and wtype in _HIGH_IMPACT_TYPES:
                    penalty = 0.15 + (injury_risk - 0.5) * 0.40  # 0.15 – 0.35
                    raw -= penalty

                #  Monotony variety bonus 
                if dominant_type is not None and wtype != dominant_type:
                    raw += 0.30

                candidates.append((wtype, intensity, raw))

        # Sort on raw score before any clamping
        candidates.sort(key=lambda x: x[2], reverse=True)

        # Top 5, max 2 per workout type
        seen_types: dict[int, int] = {}
        selected: list[tuple[int, str, float]] = []
        for wtype, intensity, raw in candidates:
            if len(selected) >= 5:
                break
            if seen_types.get(wtype, 0) >= 2:
                continue
            seen_types[wtype] = seen_types.get(wtype, 0) + 1
            selected.append((wtype, intensity, raw))

        # Normalise relative to top candidate, then scale by how good the top
        # actually is vs the theoretical maximum.  Poor-fit days → lower scores.
        top_raw = selected[0][2] if selected else 1.0
        quality = min(1.0, top_raw / THEORETICAL_MAX)  # 0–1 signal of day quality

        recommendations: list[WorkoutRecommendation] = []
        for rank, (wtype, intensity, raw) in enumerate(selected, 1):
            normalised = round(max(0.0, (raw / top_raw) * quality), 3) if top_raw > 0 else 0.0

            # Per-type base duration (sport-specific), blended with athlete history
            base_dur = _TYPE_BASE_DURATION.get(wtype, _TYPE_BASE_DURATION[9])[intensity]
            hist_avg  = avg_duration_per_type.get(wtype)

            recommendations.append(
                WorkoutRecommendation(
                    rank=rank,
                    workout_type=wtype,
                    workout_type_name=_TYPE_NAMES.get(wtype, "Other"),
                    intensity=intensity,
                    suggested_duration_minutes=_context_duration(
                        base_dur, sessions_7d, fatigue, acwr, hist_avg),
                    suggested_rpe_range=_adjusted_rpe(intensity, wtype, avg_rpe_per_type),
                    reason=_build_reason(wtype, intensity, readiness, goal, tsb, fatigue, acwr),
                    score=normalised,
                )
            )

        #  Overall advice — one place for all context signals 
        if injury_risk is not None and injury_risk > 0.7:
            advice = (
                f"Injury risk is elevated ({injury_risk * 100:.0f}/100). "
                "Stick to low-impact, low-intensity options. Avoid high-impact activities "
                "until risk indicators normalise."
            )
        elif acwr > 1.5:
            advice = (
                f"ACWR={acwr:.2f} is above the safe zone (0.8–1.3). "
                "Shorten today's session and prioritise sleep and nutrition to bring load back into range."
            )
        elif acwr > 1.3:
            advice = (
                f"ACWR={acwr:.2f} is approaching the caution zone. "
                "Moderate load only — avoid back-to-back hard sessions this week."
            )
        elif acwr < 0.8:
            advice = (
                f"ACWR={acwr:.2f} — your recent load is below the safe zone (0.8–1.3). "
                "Build back gradually: one quality session, then reassess. "
                "Avoid jumping straight to high intensity after a lighter period."
            )
        elif yesterday_was_hard:
            advice = (
                "You trained hard yesterday — today's recommendations favour recovery or easy aerobic work. "
                "A hard/easy pattern maximises adaptation and reduces injury risk."
            )
        elif dominant_type is not None:
            type_name = _TYPE_NAMES.get(dominant_type, "the same workout")
            advice = (
                f"You've been doing a lot of {type_name} this week. "
                "Mixing in a different type of session reduces monotony and targets different energy systems."
            )
        elif readiness >= 80:
            advice = (
                f"Readiness is excellent ({readiness:.0f}/100) and TSB={tsb:.0f}. "
                "This is your window for a quality session — commit to it."
            )
        elif readiness >= 65:
            advice = (
                f"Good readiness ({readiness:.0f}/100). "
                "A quality aerobic or strength session will yield solid adaptation today."
            )
        elif readiness >= 50:
            advice = (
                f"Moderate readiness ({readiness:.0f}/100), TSB={tsb:.0f}. "
                "Aim for a controlled, aerobic-focused session and leave 1–2 reps in reserve on lifts."
            )
        else:
            advice = (
                f"Below-average readiness ({readiness:.0f}/100). "
                "Keep intensity low — today's goal is consistency without digging a deeper fatigue hole."
            )

        return RecommendWorkoutResponse(
            user_id=req.user_id,
            recommendations=recommendations,
            overall_advice=advice,
            should_rest=False,
            model_version=self._version,
        )

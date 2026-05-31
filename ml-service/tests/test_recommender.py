"""
Tests for WorkoutRecommender v1.3.0

Coverage:
  - Mandatory rest gate (readiness/fatigue/TSB/ACWR thresholds)
  - Intensity caps (readiness, ACWR, per-type, injury risk)
  - Goal alignment (bonus + mismatch penalty)
  - Hard/easy alternation
  - Monotony detection (variety bonus)
  - Quality floor (scores reflect day quality, not always 1.0)
  - Personalised duration (history blend)
  - RPE feedback (adjusted range)
  - Score ordering (rank 1 always highest score)
  - Score bounds (0 ≤ score ≤ 1)
  - Top-2-per-type dedup
"""
import pytest
from app.schemas import RecommendWorkoutRequest
from app.services.recommender import WorkoutRecommender, THEORETICAL_MAX, _INTENSITIES


@pytest.fixture
def engine() -> WorkoutRecommender:
    r = WorkoutRecommender()
    r.load()
    return r


def _req(**kwargs) -> RecommendWorkoutRequest:
    """Build a minimal valid request with sensible defaults; override via kwargs."""
    defaults = dict(
        user_id="test",
        readiness_score=70,
        fatigue_level=35,
        tsb=5.0,
        acwr=1.0,
        sessions_last_7d=3,
        athlete_goal="base_fitness",
        preferred_workout_types=[],
        recent_workout_types=[],
    )
    defaults.update(kwargs)
    return RecommendWorkoutRequest(**defaults)



def _type_names(resp) -> list[str]:
    return [r.workout_type_name for r in resp.recommendations]


def _intensities(resp) -> list[str]:
    return [r.intensity for r in resp.recommendations]


def _scores(resp) -> list[float]:
    return [r.score for r in resp.recommendations]


# 1. Mandatory rest gate

class TestRestGate:
    def test_rest_on_low_readiness(self, engine):
        resp = engine.recommend(_req(readiness_score=15, fatigue_level=40, tsb=0))
        assert resp.should_rest is True

    def test_rest_on_high_fatigue(self, engine):
        resp = engine.recommend(_req(readiness_score=60, fatigue_level=88, tsb=0))
        assert resp.should_rest is True

    def test_rest_on_deep_negative_tsb(self, engine):
        resp = engine.recommend(_req(readiness_score=50, fatigue_level=55, tsb=-45))
        assert resp.should_rest is True

    def test_rest_on_extreme_acwr(self, engine):
        resp = engine.recommend(_req(acwr=2.1, readiness_score=65, fatigue_level=30, tsb=5))
        assert resp.should_rest is True

    def test_no_rest_on_good_metrics(self, engine):
        resp = engine.recommend(_req(readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0))
        assert resp.should_rest is False

    def test_rest_returns_only_recovery_intensity(self, engine):
        resp = engine.recommend(_req(readiness_score=10, fatigue_level=90, tsb=-50))
        assert resp.should_rest is True
        for rec in resp.recommendations:
            assert rec.intensity == "recovery"

    def test_rest_returns_4_options(self, engine):
        resp = engine.recommend(_req(readiness_score=10, fatigue_level=90, tsb=-50))
        assert len(resp.recommendations) == 4


# 2. Intensity caps

class TestIntensityCaps:
    def test_low_readiness_limits_intensity(self, engine):
        """readiness=25 → max intensity = recovery; no threshold/interval should appear."""
        resp = engine.recommend(_req(readiness_score=25, fatigue_level=40, tsb=-5))
        for rec in resp.recommendations:
            assert rec.intensity in ("recovery", "easy"), \
                f"Expected recovery/easy, got {rec.intensity}"

    def test_high_acwr_limits_intensity(self, engine):
        """acwr=1.6 → max = easy; no tempo/interval/threshold."""
        resp = engine.recommend(_req(acwr=1.6, readiness_score=80, fatigue_level=20, tsb=15))
        for rec in resp.recommendations:
            assert rec.intensity in ("recovery", "easy"), \
                f"ACWR=1.6 should cap at easy, got {rec.intensity}"

    def test_yoga_never_above_moderate(self, engine):
        """Yoga has a hard ceiling of moderate regardless of readiness."""
        resp = engine.recommend(_req(readiness_score=95, fatigue_level=10, tsb=20, acwr=1.0,
                                     athlete_goal="recovery",
                                     preferred_workout_types=[5]))
        yoga_recs = [r for r in resp.recommendations if r.workout_type_name == "Yoga"]
        for rec in yoga_recs:
            assert _INTENSITIES.index(rec.intensity) <= _INTENSITIES.index("moderate"), \
                f"Yoga got {rec.intensity} — should be ≤ moderate"

    def test_walking_never_above_easy(self, engine):
        """Walking has a hard ceiling of easy."""
        resp = engine.recommend(_req(readiness_score=95, fatigue_level=10, tsb=20, acwr=1.0,
                                     preferred_workout_types=[6]))
        walk_recs = [r for r in resp.recommendations if r.workout_type_name == "Walking"]
        for rec in walk_recs:
            assert _INTENSITIES.index(rec.intensity) <= _INTENSITIES.index("easy"), \
                f"Walking got {rec.intensity} — should be ≤ easy"


# 3. Goal alignment

class TestGoalAlignment:
    def test_recovery_goal_avoids_threshold(self, engine):
        """recovery goal + good readiness: threshold should still not appear."""
        resp = engine.recommend(_req(athlete_goal="recovery",
                                     readiness_score=75, fatigue_level=30, tsb=8))
        for rec in resp.recommendations:
            assert rec.intensity != "threshold", \
                "recovery goal should not produce threshold intensity"

    def test_performance_goal_prefers_hard_intensities(self, engine):
        """performance + excellent readiness: at least one tempo/interval/threshold."""
        resp = engine.recommend(_req(athlete_goal="performance",
                                     readiness_score=90, fatigue_level=15, tsb=18, acwr=1.0))
        hard = [r for r in resp.recommendations if r.intensity in ("tempo", "interval", "threshold")]
        assert len(hard) >= 1, "performance goal should include at least one hard intensity"

    def test_endurance_goal_prefers_endurance_types(self, engine):
        """endurance goal: Running/Cycling/Swimming/Rowing should dominate."""
        endurance_types = {"Running", "Cycling", "Swimming", "Rowing"}
        resp = engine.recommend(_req(athlete_goal="endurance",
                                     readiness_score=78, fatigue_level=30, tsb=10, acwr=1.0))
        endurance_count = sum(1 for r in resp.recommendations if r.workout_type_name in endurance_types)
        assert endurance_count >= 3, f"Expected ≥3 endurance types, got {endurance_count}"

    def test_strength_goal_includes_weight_training(self, engine):
        resp = engine.recommend(_req(athlete_goal="strength",
                                     readiness_score=80, fatigue_level=25, tsb=12, acwr=1.0))
        names = _type_names(resp)
        assert "Weight Training" in names or "CrossFit" in names, \
            "strength goal should include Weight Training or CrossFit"


# 4. Hard / easy alternation

class TestAlternation:
    def test_hard_yesterday_demotes_hard_today(self, engine):
        """After a threshold session, hard intensities should rank lower."""
        resp_after_hard = engine.recommend(_req(
            readiness_score=80, fatigue_level=20, tsb=15, acwr=1.0,
            athlete_goal="performance",
            yesterday_intensity="threshold",
            yesterday_workout_type=0,
        ))
        resp_fresh = engine.recommend(_req(
            readiness_score=80, fatigue_level=20, tsb=15, acwr=1.0,
            athlete_goal="performance",
        ))
        # Top pick after hard day should be easier than top pick on a fresh day
        hard_today = resp_after_hard.recommendations[0].intensity
        fresh_today = resp_fresh.recommendations[0].intensity
        assert _INTENSITIES.index(hard_today) <= _INTENSITIES.index(fresh_today), \
            f"After hard day top pick should be ≤ fresh day: {hard_today} vs {fresh_today}"

    def test_same_type_yesterday_penalised(self, engine):
        """Yesterday Running → Running should not be #1 today."""
        resp = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            athlete_goal="endurance",
            preferred_workout_types=[0, 1, 2],
            yesterday_workout_type=0,   # Running
        ))
        assert resp.recommendations[0].workout_type_name != "Running", \
            "Running was done yesterday and should not be the top recommendation"

    def test_no_yesterday_data_no_alternation_penalty(self, engine):
        """Without yesterday context, no alternation penalty is applied."""
        resp = engine.recommend(_req(
            readiness_score=85, fatigue_level=15, tsb=20, acwr=1.0,
            athlete_goal="performance",
        ))
        # Should freely recommend hard intensities
        intensities = _intensities(resp)
        assert any(i in ("tempo", "interval", "threshold") for i in intensities), \
            "Without yesterday context, hard intensities should be available"


# 5. Injury risk

class TestInjuryRisk:
    HIGH_IMPACT = {"Running", "HIIT", "CrossFit"}

    def test_high_injury_risk_excludes_high_impact(self, engine):
        """injury_risk=0.85 → Running, HIIT, CrossFit should not appear in top 5."""
        resp = engine.recommend(_req(
            readiness_score=70, fatigue_level=35, tsb=5, acwr=1.0,
            injury_risk=0.85,
        ))
        for rec in resp.recommendations:
            assert rec.workout_type_name not in self.HIGH_IMPACT, \
                f"{rec.workout_type_name} should be excluded at injury_risk=0.85"

    def test_moderate_injury_risk_reduces_high_impact_scores(self, engine):
        """injury_risk=0.6 → high-impact types get a score penalty vs no injury risk."""
        resp_injured = engine.recommend(_req(
            readiness_score=80, fatigue_level=20, tsb=15, acwr=1.0,
            athlete_goal="performance", preferred_workout_types=[0, 4],
            injury_risk=0.6,
        ))
        resp_healthy = engine.recommend(_req(
            readiness_score=80, fatigue_level=20, tsb=15, acwr=1.0,
            athlete_goal="performance", preferred_workout_types=[0, 4],
        ))
        # Running's rank should be worse (higher number) when injured
        def rank_of(resp, name):
            for rec in resp.recommendations:
                if rec.workout_type_name == name:
                    return rec.rank
            return 99

        run_injured = rank_of(resp_injured, "Running")
        run_healthy = rank_of(resp_healthy, "Running")
        assert run_injured >= run_healthy, \
            f"Running rank should be worse when injured: {run_injured} vs {run_healthy}"

    def test_low_injury_risk_no_restriction(self, engine):
        """injury_risk=0.2 → no additional restrictions applied."""
        resp = engine.recommend(_req(
            readiness_score=85, fatigue_level=15, tsb=18, acwr=1.0,
            athlete_goal="performance", preferred_workout_types=[0],
            injury_risk=0.2,
        ))
        names = _type_names(resp)
        assert "Running" in names, "Running should appear with low injury risk"


# 6. Monotony detection

class TestMonotony:
    def test_dominant_type_not_recommended_first(self, engine):
        """If Running is 5/5 sessions (100%) → Running should not be #1."""
        resp = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            athlete_goal="base_fitness",
            preferred_workout_types=[0],
            recent_workout_types=[0],
            sessions_per_type_7d={0: 5},
        ))
        assert resp.recommendations[0].workout_type_name != "Running", \
            "Dominant Running (100%) should not be the top pick"

    def test_variety_bonus_elevates_non_dominant(self, engine):
        """Non-dominant types should get higher scores than without monotony data."""
        resp_mono = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            sessions_per_type_7d={0: 4},  # Running is dominant
        ))
        resp_normal = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
        ))
        # In the monotony scenario, non-Running types should score higher
        non_running_mono = next(
            (r.score for r in resp_mono.recommendations if r.workout_type_name != "Running"), None
        )
        non_running_normal = next(
            (r.score for r in resp_normal.recommendations if r.workout_type_name != "Running"), None
        )
        if non_running_mono and non_running_normal:
            assert non_running_mono >= non_running_normal, \
                "Variety bonus should elevate non-dominant types"

    def test_no_monotony_without_data(self, engine):
        """Without sessions_per_type_7d, no variety bonus is applied."""
        # Just check the engine doesn't error and returns valid results
        resp = engine.recommend(_req(readiness_score=75, fatigue_level=30, tsb=8))
        assert len(resp.recommendations) > 0


# 7. Quality floor

class TestQualityFloor:
    def test_bad_day_scores_below_one(self, engine):
        """On a genuinely bad day, even the top recommendation should score < 1.0."""
        resp = engine.recommend(_req(
            readiness_score=28,
            fatigue_level=68,
            tsb=-25,
            acwr=1.05,
        ))
        assert resp.should_rest is False  # not bad enough for forced rest
        top_score = resp.recommendations[0].score
        assert top_score < 1.0, f"Bad day top score should be < 1.0, got {top_score}"

    def test_excellent_day_scores_near_one(self, engine):
        """On an excellent day, the top recommendation should score close to 1.0."""
        resp = engine.recommend(_req(
            readiness_score=92,
            fatigue_level=10,
            tsb=20,
            acwr=1.05,
            athlete_goal="performance",
            preferred_workout_types=[0, 1],
        ))
        top_score = resp.recommendations[0].score
        assert top_score >= 0.80, f"Excellent day top score should be ≥ 0.80, got {top_score}"

    def test_bad_day_scores_lower_than_good_day(self, engine):
        """Top score on a bad day should be strictly lower than on a good day.
        Use 'performance' goal: on a good day hard intensities are available and
        goal-aligned (high raw score); on a bad day only easy/recovery pass the cap
        and misalign with the performance goal (mismatch penalty) → lower quality.
        """
        resp_good = engine.recommend(_req(
            readiness_score=90, fatigue_level=15, tsb=18, acwr=1.0,
            athlete_goal="performance",
        ))
        resp_bad = engine.recommend(_req(
            readiness_score=30, fatigue_level=70, tsb=-20, acwr=1.0,
            athlete_goal="performance",
        ))
        assert resp_good.recommendations[0].score > resp_bad.recommendations[0].score


# 8. Personalised duration

class TestPersonalisedDuration:
    def test_history_blended_into_duration(self, engine):
        """With a long history (90 min avg Cycling), Cycling duration > default."""
        resp_with_history = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            athlete_goal="endurance",
            preferred_workout_types=[1],
            avg_duration_per_type={1: 90.0},  # Cycling avg 90 min
        ))
        resp_no_history = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            athlete_goal="endurance",
            preferred_workout_types=[1],
        ))
        cycling_hist = next(
            (r.suggested_duration_minutes for r in resp_with_history.recommendations
             if r.workout_type_name == "Cycling"), None)
        cycling_base = next(
            (r.suggested_duration_minutes for r in resp_no_history.recommendations
             if r.workout_type_name == "Cycling"), None)

        if cycling_hist and cycling_base:
            assert cycling_hist > cycling_base, \
                f"History avg=90 should produce longer duration: {cycling_hist} vs {cycling_base}"

    def test_short_history_reduces_duration(self, engine):
        """With short history (20 min avg Running), Running duration < default."""
        resp_short = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            preferred_workout_types=[0],
            avg_duration_per_type={0: 20.0},
        ))
        resp_default = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            preferred_workout_types=[0],
        ))
        run_short = next(
            (r.suggested_duration_minutes for r in resp_short.recommendations
             if r.workout_type_name == "Running"), None)
        run_default = next(
            (r.suggested_duration_minutes for r in resp_default.recommendations
             if r.workout_type_name == "Running"), None)

        if run_short and run_default:
            assert run_short < run_default, \
                f"Short history should reduce duration: {run_short} vs {run_default}"

    def test_min_duration_floor(self, engine):
        """Duration should never go below 15 minutes."""
        resp = engine.recommend(_req(
            readiness_score=28, fatigue_level=70, tsb=-20, acwr=1.6,
            sessions_last_7d=6,
        ))
        for rec in resp.recommendations:
            assert rec.suggested_duration_minutes >= 15, \
                f"{rec.workout_type_name} duration {rec.suggested_duration_minutes} < 15 min floor"


# 9. RPE feedback calibration 

class TestRpeFeedback:
    def test_high_historical_rpe_raises_suggestion(self, engine):
        """Athlete always runs at RPE 8+ → Running moderate RPE range should shift up."""
        resp = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            athlete_goal="base_fitness",
            preferred_workout_types=[0],
            avg_rpe_per_type={0: 8.5},   # Running avg RPE 8.5
        ))
        running_recs = [r for r in resp.recommendations if r.workout_type_name == "Running"]
        if running_recs:
            rpe_min, rpe_max = running_recs[0].suggested_rpe_range
            # standard moderate = (5,6); shifted should be (6,7)
            assert rpe_max >= 6, \
                f"High historical RPE should raise suggested range, got {rpe_min}-{rpe_max}"

    def test_low_historical_rpe_lowers_suggestion(self, engine):
        """_adjusted_rpe: easy (3,5) with hist=2.0 (≤ 3-1=2) must shift down to (2,4)."""
        from app.services.recommender import _adjusted_rpe
        rpe_min, rpe_max = _adjusted_rpe("easy", 1, {1: 2.0})
        assert rpe_min == 2, f"Expected shifted min=2, got {rpe_min}"
        assert rpe_max == 4, f"Expected shifted max=4, got {rpe_max}"

    def test_low_historical_rpe_integration(self, engine):
        """In a full recommendation call, low hist RPE shifts any Cycling rec's range down."""
        resp = engine.recommend(_req(
            readiness_score=40, fatigue_level=50, tsb=-5, acwr=1.0,
            athlete_goal="base_fitness",
            preferred_workout_types=[1],
            avg_rpe_per_type={1: 2.0},   # Cycling avg RPE 2.0
        ))
        # readiness=40 → max=easy; Cycling easy (3,5) → shifted to (2,4)
        cycling_easy = next(
            (r for r in resp.recommendations
             if r.workout_type_name == "Cycling" and r.intensity == "easy"),
            None,
        )
        assert cycling_easy is not None, "Expected Cycling easy in top 5 at low readiness"
        rpe_min, rpe_max = cycling_easy.suggested_rpe_range
        assert rpe_min <= 2, \
            f"Cycling easy with hist_rpe=2.0 should give rpe_min=2, got {rpe_min}"

    def test_rpe_within_bounds(self, engine):
        """Suggested RPE range must always stay within 1–10."""
        resp = engine.recommend(_req(
            readiness_score=75, fatigue_level=30, tsb=8, acwr=1.0,
            avg_rpe_per_type={0: 10.0, 1: 0.5},  # extreme values
        ))
        for rec in resp.recommendations:
            lo, hi = rec.suggested_rpe_range
            assert 1 <= lo <= 10, f"RPE min out of bounds: {lo}"
            assert 1 <= hi <= 10, f"RPE max out of bounds: {hi}"
            assert lo <= hi, f"RPE min > max: {lo} > {hi}"


# 10. General invariants

class TestInvariants:
    def test_always_returns_5_non_rest(self, engine):
        """Non-rest scenarios always return exactly 5 recommendations."""
        resp = engine.recommend(_req(readiness_score=70, fatigue_level=35, tsb=5))
        assert resp.should_rest is False
        assert len(resp.recommendations) == 5

    def test_ranks_are_sequential(self, engine):
        resp = engine.recommend(_req())
        ranks = [r.rank for r in resp.recommendations]
        assert ranks == list(range(1, len(ranks) + 1)), f"Ranks not sequential: {ranks}"

    def test_scores_descending(self, engine):
        """Scores must be in descending order (rank 1 = best)."""
        resp = engine.recommend(_req(readiness_score=75, fatigue_level=30, tsb=8))
        scores = _scores(resp)
        assert scores == sorted(scores, reverse=True), \
            f"Scores not descending: {scores}"

    def test_all_scores_between_0_and_1(self, engine):
        resp = engine.recommend(_req(readiness_score=75, fatigue_level=30, tsb=8))
        for rec in resp.recommendations:
            assert 0.0 <= rec.score <= 1.0, f"Score out of bounds: {rec.score}"

    def test_max_2_recs_per_type(self, engine):
        """No workout type should appear more than twice."""
        resp = engine.recommend(_req(readiness_score=75, fatigue_level=30, tsb=8))
        from collections import Counter
        counts = Counter(r.workout_type for r in resp.recommendations)
        for wtype, count in counts.items():
            assert count <= 2, f"Type {wtype} appears {count} times (max 2)"

    def test_model_version(self, engine):
        resp = engine.recommend(_req())
        assert resp.model_version == "1.3.0"

    def test_no_intensity_above_cap(self, engine):
        """All recommended intensities must be within the effective cap."""
        # readiness=40 → max = easy
        resp = engine.recommend(_req(readiness_score=40, fatigue_level=50, tsb=-5))
        allowed = {"recovery", "easy"}
        for rec in resp.recommendations:
            assert rec.intensity in allowed, \
                f"{rec.workout_type_name} got {rec.intensity}, expected ≤ easy"

    def test_all_goals_return_valid_response(self, engine):
        """Every valid athlete_goal should return a non-error response."""
        goals = ["base_fitness", "endurance", "strength", "performance", "recovery"]
        for goal in goals:
            resp = engine.recommend(_req(
                readiness_score=70, fatigue_level=35, tsb=5, acwr=1.0,
                athlete_goal=goal,
            ))
            assert len(resp.recommendations) > 0, f"Goal '{goal}' returned no recommendations"
            assert resp.model_version == "1.3.0"

    def test_graceful_with_no_extended_context(self, engine):
        """Engine must work without any v1.3.0 optional fields."""
        req = RecommendWorkoutRequest(
            user_id="minimal",
            readiness_score=65,
            fatigue_level=40,
            tsb=2.0,
            acwr=1.0,
            sessions_last_7d=3,
            athlete_goal="base_fitness",
            preferred_workout_types=[],
            recent_workout_types=[],
            # No injury_risk, no yesterday_*, no sessions_per_type_7d, etc.
        )
        resp = engine.recommend(req)
        assert len(resp.recommendations) == 5
        assert 0.0 <= resp.recommendations[0].score <= 1.0

    def test_overall_advice_non_empty(self, engine):
        resp = engine.recommend(_req())
        assert resp.overall_advice and len(resp.overall_advice) > 10

    @pytest.mark.parametrize("acwr,expected_max", [
        (0.3,  "moderate"),   # < 0.8 → moderate cap
        (0.7,  "moderate"),   # < 0.8 → moderate cap
        (0.9,  "threshold"),  # safe zone 0.8–1.3 → no cap
        (1.35, "moderate"),
        (1.6,  "easy"),
    ])
    def test_acwr_intensity_cap(self, engine, acwr, expected_max):
        """ACWR buckets map to the correct intensity ceiling."""
        resp = engine.recommend(_req(
            readiness_score=95, fatigue_level=5, tsb=25, acwr=acwr,
        ))
        max_idx = _INTENSITIES.index(expected_max)
        for rec in resp.recommendations:
            assert _INTENSITIES.index(rec.intensity) <= max_idx, \
                f"ACWR={acwr}: {rec.intensity} exceeds cap {expected_max}"

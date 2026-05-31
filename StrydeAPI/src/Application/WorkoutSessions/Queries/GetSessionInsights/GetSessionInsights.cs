using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.WorkoutSessions.Queries.GetSessionInsights;

public record GetSessionInsightsQuery(int SessionId) : IRequest<SessionInsightsVm>;

public class SessionInsightsVm
{
    /// <summary>"Recovered" | "Neutral" | "Fatigued" | "Overreached"</summary>
    public required string RecoveryStatus { get; init; }
    public required string RecoveryColor { get; init; }   // "green" | "yellow" | "orange" | "red"
    public required string RecoveryMessage { get; init; }
    public required List<string> Tips { get; init; }
    public NextWorkoutVm? NextWorkout { get; init; }
    public required RecentActivityVm RecentActivity { get; init; }
}

public class NextWorkoutVm
{
    public required string WorkoutType { get; init; }
    public required string Intensity { get; init; }   // "easy" | "moderate" | "hard"
    public required string Duration { get; init; }    // e.g. "30–45 min"
    public required string Reason { get; init; }
}

public class RecentActivityVm
{
    public int SessionsLast7Days { get; init; }
    public double AverageRpeLast7Days { get; init; }
    public int ConsecutiveActiveDays { get; init; }
    public int DaysSinceLastSession { get; init; }
    public bool HadRestDayYesterday { get; init; }
}

public class GetSessionInsightsQueryHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<GetSessionInsightsQuery, SessionInsightsVm>
{
    public async Task<SessionInsightsVm> Handle(GetSessionInsightsQuery request, CancellationToken ct)
    {
        var session = await context.WorkoutSessions
            .Include(s => s.TrainingLoadMetric)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId && s.UserId == user.Id, ct);

        Guard.Against.NotFound(request.SessionId, session);

        // Last 14 days of sessions (excluding current)
        var cutoff = session.StartTime.AddDays(-14);
        var recentSessions = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                     && s.Id != session.Id
                     && s.StartTime >= cutoff
                     && s.Status == SessionStatus.Completed)
            .OrderByDescending(s => s.StartTime)
            .Select(s => new { s.WorkoutType, s.Rpe, s.StartTime, s.DurationMinutes })
            .ToListAsync(ct);

        var tsb = session.TrainingLoadMetric?.TrainingStressBalance;
        var today = session.StartTime.Date;

        //  Recent activity summary 
        var last7 = recentSessions.Where(s => s.StartTime >= session.StartTime.AddDays(-7)).ToList();
        var activeDays = recentSessions
            .Select(s => s.StartTime.Date)
            .Distinct()
            .OrderByDescending(d => d)
            .TakeWhile((d, i) => d == today.AddDays(-i - 1))
            .Count();

        var hadRestYesterday = !recentSessions.Any(s => s.StartTime.Date == today.AddDays(-1));
        var daysSinceLast = recentSessions.Any()
            ? (int)(today - recentSessions.First().StartTime.Date).TotalDays
            : 99;

        var recentActivity = new RecentActivityVm
        {
            SessionsLast7Days = last7.Count,
            AverageRpeLast7Days = last7.Any() ? Math.Round(last7.Average(s => s.Rpe), 1) : 0,
            ConsecutiveActiveDays = activeDays,
            DaysSinceLastSession = daysSinceLast,
            HadRestDayYesterday = hadRestYesterday,
        };

        var currentSRpe = session.TrainingLoadMetric?.SRpe ?? (session.Rpe * session.DurationMinutes);

        //  Recovery status 
        var (recoveryStatus, recoveryColor, recoveryMessage) =
            DetermineRecovery(tsb, activeDays, session.Rpe, session.DurationMinutes, currentSRpe);

        //  Tips 
        var tips = BuildTips(session.WorkoutType, session.Rpe, session.DurationMinutes,
            activeDays, hadRestYesterday, last7.Select(s => s.WorkoutType).ToList(),
            last7.Select(s => s.Rpe).ToList(), tsb, currentSRpe);

        //  Next workout recommendation 
        var nextWorkout = BuildNextWorkout(session.WorkoutType, session.Rpe, session.DurationMinutes, tsb, activeDays, hadRestYesterday);

        return new SessionInsightsVm
        {
            RecoveryStatus = recoveryStatus,
            RecoveryColor = recoveryColor,
            RecoveryMessage = recoveryMessage,
            Tips = tips,
            NextWorkout = nextWorkout,
            RecentActivity = recentActivity,
        };
    }

    private static (string status, string color, string message) DetermineRecovery(
        double? tsb, int consecutiveDays, int rpe, int durationMinutes, double currentSRpe)
    {
        // Overreached: extreme session load OR severe cumulative fatigue
        var extremeSession = rpe >= 9 && durationMinutes >= 90;
        var veryHighSRpe = currentSRpe >= 1500;
        if (tsb < -25 || consecutiveDays >= 7 || (extremeSession && tsb <= 0) || veryHighSRpe)
            return ("Overreached", "red",
                $"This was an extremely demanding session (sRPE {currentSRpe:F0}). Full rest tomorrow is strongly recommended — your body needs 24–48 h to recover.");

        // Fatigued: hard session OR moderate cumulative load
        var hardSession = rpe >= 8 && durationMinutes >= 60;
        var highSRpe = currentSRpe >= 800;
        if (tsb < -10 || consecutiveDays >= 5 || hardSession || highSRpe)
            return ("Fatigued", "orange",
                $"Hard effort today (sRPE {currentSRpe:F0}, RPE {rpe}). Your body needs recovery — keep tomorrow easy or rest completely.");

        // Moderate session — neutral
        var moderateSession = rpe >= 6 && durationMinutes >= 45;
        if (moderateSession)
            return ("Neutral", "yellow",
                $"Solid session (sRPE {currentSRpe:F0}). You can train tomorrow, but keep the intensity moderate.");

        if (tsb > 15)
            return ("Recovered", "green",
                "You are well-rested and primed for performance. Good time to tackle a quality session.");

        return ("Neutral", "yellow",
            "Training load is balanced. Maintain consistency and listen to your body.");
    }

    private static List<string> BuildTips(
        WorkoutType type, int rpe, int duration,
        int consecutiveDays, bool hadRestYesterday,
        List<WorkoutType> recentTypes, List<int> recentRpes,
        double? tsb, double currentSRpe)
    {
        var tips = new List<string>();

        //  Universal tips based on current session load 
        if (currentSRpe >= 1500)
            tips.Add($"sRPE of {currentSRpe:F0} is extremely high. This level of load should happen at most once every 1–2 weeks with adequate recovery in between.");
        else if (currentSRpe >= 800)
            tips.Add($"sRPE of {currentSRpe:F0} indicates a very demanding session. Prioritise sleep, hydration, and nutrition today.");

        if (rpe == 10)
            tips.Add("RPE 10 — maximum effort. Do not train hard again until you feel fully recovered. Two easy days minimum.");
        else if (rpe >= 8 && duration >= 60)
            tips.Add($"RPE {rpe} sustained for {duration} min is significant. Plan at least one easy day before your next hard effort.");

        if (consecutiveDays >= 3 && recentRpes.Take(3).All(r => r >= 7))
            tips.Add("Three or more hard sessions back-to-back detected. Schedule an easy or rest day to avoid overreaching.");

        if (consecutiveDays >= 6)
            tips.Add($"{consecutiveDays} consecutive active days — your body needs at least one full rest day per week.");

        if (hadRestYesterday && rpe >= 7)
            tips.Add("Good timing — a rest day before a hard effort is ideal for performance.");

        //  Type-specific tips 
        switch (type)
        {
            case WorkoutType.Running:
                if (rpe >= 8)
                    tips.Add("After a hard run, easy jogging or complete rest tomorrow will reduce injury risk more than another quality session.");
                else if (rpe <= 4)
                    tips.Add("Easy aerobic run — great for building your aerobic base. Your body is ready for more tomorrow.");

                if (duration >= 90)
                    tips.Add("Long run completed. Prioritise carbohydrate replenishment in the next 30–60 minutes.");
                break;

            case WorkoutType.Cycling:
                if (rpe >= 8)
                    tips.Add("High-intensity cycling stresses the cardiovascular system heavily. Spin easy or rest tomorrow.");
                if (duration >= 120)
                    tips.Add("Long ride — refuel promptly and consider a sports massage or compression if available.");
                break;

            case WorkoutType.Swimming:
                if (rpe >= 7)
                    tips.Add("Hard swim session — upper body and lats need 24–48 h to recover. Consider lower-body or easy cardio tomorrow.");
                else
                    tips.Add("Swimming is excellent low-impact recovery. You can train again tomorrow at moderate intensity.");
                break;

            case WorkoutType.WeightTraining:
                var hadStrengthYesterday = recentTypes.Any(t =>
                    t == WorkoutType.WeightTraining || t == WorkoutType.CrossFit);
                if (hadStrengthYesterday)
                    tips.Add("Consecutive strength days detected. Rotate muscle groups or add a cardio day to allow full recovery.");
                if (rpe >= 8)
                    tips.Add("Heavy lifting session. Protein intake within 1–2 hours supports muscle repair.");
                break;

            case WorkoutType.HIIT:
                tips.Add("HIIT places high metabolic stress on the body — allow at least one easy day before the next high-intensity session.");
                if (recentTypes.Any(t => t == WorkoutType.HIIT))
                    tips.Add("Consecutive HIIT sessions increase injury and overtraining risk. Mix in steady-state cardio or strength work.");
                break;

            case WorkoutType.CrossFit:
                if (rpe >= 7)
                    tips.Add("CrossFit at high RPE is highly demanding. Rest or light active recovery tomorrow will improve adaptation.");
                tips.Add("Ensure adequate protein and carbohydrate intake post-session to support recovery.");
                break;

            case WorkoutType.Yoga:
            case WorkoutType.Walking:
                tips.Add("Active recovery session — helps flush metabolic waste and reduces muscle soreness without adding significant load.");
                break;

            case WorkoutType.Rowing:
                if (rpe >= 7)
                    tips.Add("Rowing at high intensity engages the full body. Allow 24–48 h before another hard rowing session.");
                break;
        }

        //  TSB-based tips 
        if (tsb.HasValue)
        {
            if (tsb < -20)
                tips.Add($"TSB is {tsb:F0} — you are carrying significant fatigue. Reducing training volume this week will improve your fitness long-term.");
            else if (tsb > 20)
                tips.Add($"TSB is {tsb:F0} — you are very fresh. Consider adding a quality session in the next 1–2 days before freshness fades.");
        }

        return tips;
    }

    private static NextWorkoutVm BuildNextWorkout(
        WorkoutType type, int rpe, int durationMinutes, double? tsb, int consecutiveDays, bool hadRestYesterday)
    {
        // Forced rest: extreme single session OR cumulative overload
        if (tsb < -25 || consecutiveDays >= 6 || (rpe >= 9 && durationMinutes >= 60))
            return new NextWorkoutVm
            {
                WorkoutType = "Rest / Walking",
                Intensity = "Very easy",
                Duration = "0–30 min",
                Reason = "Fatigue is too high to benefit from another hard session. Rest or a short walk will do more for your fitness right now."
            };

        // Fatigued — drop intensity
        if (tsb < -10 || (consecutiveDays >= 4 && rpe >= 7))
        {
            var recoveryType = type switch
            {
                WorkoutType.Running => "Easy Run or Walking",
                WorkoutType.Cycling => "Easy Spin",
                WorkoutType.Swimming => "Easy Swim",
                WorkoutType.WeightTraining => "Mobility / Light Cardio",
                WorkoutType.HIIT or WorkoutType.CrossFit => "Yoga or Walking",
                _ => "Active Recovery"
            };
            return new NextWorkoutVm
            {
                WorkoutType = recoveryType,
                Intensity = "Easy",
                Duration = "20–40 min",
                Reason = "Training load is elevated. A lighter session accelerates recovery without adding more stress."
            };
        }

        // Recovered — push harder
        if (tsb > 10 && hadRestYesterday)
        {
            var qualityType = type switch
            {
                WorkoutType.Running => "Tempo Run or Intervals",
                WorkoutType.Cycling => "Intervals or Threshold Ride",
                WorkoutType.Swimming => "Threshold Swim",
                WorkoutType.WeightTraining => "Heavy Compound Lifts",
                WorkoutType.HIIT => "Full HIIT Session",
                WorkoutType.CrossFit => "CrossFit WOD",
                _ => "Moderate-Hard Cardio"
            };
            return new NextWorkoutVm
            {
                WorkoutType = qualityType,
                Intensity = "Hard",
                Duration = "40–60 min",
                Reason = "You are well-rested and primed. This is a good window to tackle a quality session."
            };
        }

        // Post-hard session — cross-training or easy same sport
        if (rpe >= 8)
        {
            var easyType = type switch
            {
                WorkoutType.Running => "Easy Cycling or Swimming",
                WorkoutType.Cycling => "Easy Run or Yoga",
                WorkoutType.WeightTraining => "Easy Cardio (Run / Cycle)",
                WorkoutType.HIIT or WorkoutType.CrossFit => "Yoga or Easy Walk",
                _ => "Easy Cross-Training"
            };
            return new NextWorkoutVm
            {
                WorkoutType = easyType,
                Intensity = "Easy",
                Duration = "30–45 min",
                Reason = "Follow a hard session with low-intensity cross-training to maintain momentum without adding fatigue."
            };
        }

        // Default — same type, moderate
        var defaultType = type switch
        {
            WorkoutType.Running => "Moderate Run",
            WorkoutType.Cycling => "Steady Ride",
            WorkoutType.Swimming => "Moderate Swim",
            WorkoutType.WeightTraining => "Strength Training",
            WorkoutType.HIIT => "Moderate Cardio",
            WorkoutType.CrossFit => "CrossFit or Strength",
            WorkoutType.Yoga => "Yoga or Mobility",
            WorkoutType.Walking => "Brisk Walk or Easy Run",
            WorkoutType.Rowing => "Moderate Row",
            _ => "Moderate Workout"
        };
        return new NextWorkoutVm
        {
            WorkoutType = defaultType,
            Intensity = "Moderate",
            Duration = "35–50 min",
            Reason = "Training load is in a healthy range. Maintain consistency with a moderate effort."
        };
    }
}

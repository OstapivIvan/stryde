namespace Stryde.Application.Analytics.Queries.GetSrpeFeedback;

public class SrpeFeedbackVm
{
    public string AthleteUserId { get; set; } = string.Empty;

    /// <summary>Number of sessions with athlete-reported RPE in the last 60 sessions.</summary>
    public int SessionsAnalysed { get; set; }

    /// <summary>Mean difference: ActualRPE - InputRPE. Positive = athlete feels harder than reported.</summary>
    public double AverageRpeGap { get; set; }

    /// <summary>Human-readable bias diagnosis for the coach.</summary>
    public string SystematicBias { get; set; } = string.Empty;

    public List<SrpeWeeklyTrend> WeeklyTrend { get; set; } = [];

    /// <summary>20 most recent sessions with per-session gap and alert flag.</summary>
    public List<SrpeFeedbackRow> RecentSessions { get; set; } = [];
}

public class SrpeFeedbackRow
{
    public int SessionId { get; set; }
    public DateTimeOffset Date { get; set; }
    public string WorkoutType { get; set; } = string.Empty;

    /// <summary>RPE value entered at session creation (before workout).</summary>
    public int InputRpe { get; set; }

    /// <summary>RPE reported by the athlete post-workout.</summary>
    public int AthleteRpe { get; set; }

    /// <summary>Difference: AthleteRpe - InputRpe. Negative = easier than planned.</summary>
    public double RpeGap { get; set; }

    /// <summary>HR-based RPE estimate from tracker (if HR data was recorded).</summary>
    public double? TrackerRpeEst { get; set; }

    /// <summary>Difference: AthleteRpe - TrackerRpeEst.</summary>
    public double? TrackerGap { get; set; }

    /// <summary>True when |RpeGap| > 2 — significant discrepancy requiring coach attention.</summary>
    public bool Alert { get; set; }
}

public class SrpeWeeklyTrend
{
    public string WeekLabel { get; set; } = string.Empty;
    public int SessionCount { get; set; }
    public double AvgInputRpe { get; set; }
    public double AvgActualRpe { get; set; }

    /// <summary>Weekly average gap (ActualRPE - InputRPE).</summary>
    public double AvgGap { get; set; }

    public int AlertCount { get; set; }
}

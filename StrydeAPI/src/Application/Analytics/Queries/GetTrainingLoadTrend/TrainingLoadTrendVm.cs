namespace Stryde.Application.Analytics.Queries.GetTrainingLoadTrend;

public class TrainingLoadTrendVm
{
    public DateTimeOffset From { get; set; }
    public DateTimeOffset To { get; set; }
    public int TotalSessions { get; set; }

    /// <summary>Period total — Foster sRPE (RPE × Duration).</summary>
    public double TotalSRpe { get; set; }

    /// <summary>Period total — Tracker sRPE (HR-derived RPEest × Duration × IntensityFactor).</summary>
    public double TotalSRpeTracker { get; set; }

    /// <summary>Period total — Edwards TRIMP (zone-weighted minutes).</summary>
    public double TotalEdwardsTrImp { get; set; }

    /// <summary>Period total — Lucy/Stagno TRIMP (D × HRr × e^(1.92·HRr)).</summary>
    public double TotalLucyTrImp { get; set; }

    /// <summary>Period total — Bannister / Relative Effort (D × HRr × 0.64 × e^(1.92·HRr) × 1.5).</summary>
    public double TotalRelativeEffort { get; set; }

    public double AverageRpe { get; set; }
    public List<DailyLoadPoint> DailyLoads { get; set; } = [];
}

public class DailyLoadPoint
{
    public DateOnly Date { get; set; }

    //  Daily session totals — all sRPE methods 

    /// <summary>Foster sRPE daily total.</summary>
    public double TotalSRpe { get; set; }

    /// <summary>Tracker sRPE daily total (requires HR data).</summary>
    public double TotalSRpeTracker { get; set; }

    /// <summary>Edwards TRIMP daily total (requires HR data).</summary>
    public double TotalEdwardsTrImp { get; set; }

    /// <summary>Lucy/Stagno TRIMP daily total (requires HR data).</summary>
    public double TotalLucyTrImp { get; set; }

    /// <summary>Bannister / Relative Effort daily total (requires HR data).</summary>
    public double TotalRelativeEffort { get; set; }

    public int SessionCount { get; set; }
    public int TotalDurationMinutes { get; set; }
    public double AverageRpe { get; set; }

    //  Foster-based ATL / CTL / TSB 

    /// <summary>7-day acute training load (rolling sum of Foster sRPE).</summary>
    public double AcuteTrainingLoad { get; set; }

    /// <summary>28-day chronic training load (rolling average × 7, Foster sRPE).</summary>
    public double ChronicTrainingLoad { get; set; }

    /// <summary>Training Stress Balance = CTL − ATL (Foster).</summary>
    public double TrainingStressBalance { get; set; }

    // ── Tracker-based ATL / CTL / TSB 

    /// <summary>7-day ATL using Tracker sRPE (HR-derived). Null/zero for days without HR data.</summary>
    public double AcuteTrainingLoadTracker { get; set; }

    /// <summary>28-day CTL using Tracker sRPE.</summary>
    public double ChronicTrainingLoadTracker { get; set; }

    /// <summary>TSB = CTL − ATL using Tracker sRPE.</summary>
    public double TrainingStressBalanceTracker { get; set; }
}

using Stryde.Application.Common.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.Analytics.Queries.GetSrpeAccuracy;

public record GetSrpeAccuracyQuery : IRequest<SrpeAccuracyVm>
{
    public DateTimeOffset? From { get; init; }
    public DateTimeOffset? To { get; init; }
}

public class GetSrpeAccuracyQueryHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<GetSrpeAccuracyQuery, SrpeAccuracyVm>
{
    public async Task<SrpeAccuracyVm> Handle(GetSrpeAccuracyQuery request, CancellationToken cancellationToken)
    {
        var from = request.From ?? DateTimeOffset.UtcNow.AddDays(-365);
        var to   = request.To   ?? DateTimeOffset.UtcNow;

        // Load sessions where athlete actually reported their RPE
        var sessions = await context.WorkoutSessions
            .Where(s => s.UserId == user.Id
                     && s.AthleteReportedRpe.HasValue
                     && s.StartTime >= from
                     && s.StartTime <= to)
            .Select(s => new
            {
                s.AthleteReportedRpe,
                s.Rpe,
                s.DurationMinutes,
                Metric = s.TrainingLoadMetric
            })
            .ToListAsync(cancellationToken);

        if (sessions.Count == 0)
            return new SrpeAccuracyVm { SampleSize = 0, Methods = [] };

        var ground = sessions
            .Select(s => (double)s.AthleteReportedRpe!.Value)
            .ToArray();

        // Build method predictions aligned to ground truth
        // Each prediction is normalised to RPE scale (1-10) to allow cross-method comparison
        var methods = new List<SrpeMethodAccuracyDto>();

        // Foster sRPE: convert back to RPE scale = SRpe / Duration
        var fosterPred = sessions.Select(s =>
            s.DurationMinutes > 0
                ? Math.Clamp((double)s.Rpe, 1, 10)   // Rpe is the input — compare directly
                : (double?)null).ToArray();
        methods.Add(Score("Foster (input RPE)", fosterPred, ground));

        // Tracker sRPE: use RPE estimate (already 1-10)
        var trackerPred = sessions.Select(s =>
            s.Metric?.RpeEstimate).ToArray();
        methods.Add(Score("Tracker sRPE (HR-based RPE estimate)", trackerPred, ground));

        // Edwards TRIMP: normalise to 1-10 by dividing by duration, then scale
        // EdwardsTRIMP / Duration gives average zone weight (1-5), ×2 → 1-10 range
        var edwardsPred = sessions.Select(s =>
            s.DurationMinutes > 0 && s.Metric?.EdwardsTrImp.HasValue == true
                ? Math.Clamp(s.Metric.EdwardsTrImp!.Value / s.DurationMinutes * 2.0, 1, 10)
                : (double?)null).ToArray();
        methods.Add(Score("Edwards TRIMP (normalised)", edwardsPred, ground));

        // Lucy TRIMP: use same normalisation
        var lucyPred = sessions.Select(s =>
            s.DurationMinutes > 0 && s.Metric?.LucyTrImp.HasValue == true
                ? Math.Clamp(s.Metric.LucyTrImp!.Value / s.DurationMinutes * 2.0, 1, 10)
                : (double?)null).ToArray();
        methods.Add(Score("Lucy TRIMP (normalised)", lucyPred, ground));

        // Bannister / Relative Effort: normalise similarly
        var bannisterPred = sessions.Select(s =>
            s.DurationMinutes > 0 && s.Metric?.RelativeEffort.HasValue == true
                ? Math.Clamp(s.Metric.RelativeEffort!.Value / s.DurationMinutes * 2.0 / 1.5, 1, 10)
                : (double?)null).ToArray();
        methods.Add(Score("Bannister TRIMP / Relative Effort (normalised)", bannisterPred, ground));

        var bestMethod = methods
            .Where(m => m.SampleSize > 0)
            .OrderBy(m => m.Mae)
            .FirstOrDefault()?.MethodName;

        return new SrpeAccuracyVm
        {
            SampleSize = sessions.Count,
            PeriodFrom = from,
            PeriodTo   = to,
            Methods    = methods,
            BestMethodByMae = bestMethod
        };
    }

    private static SrpeMethodAccuracyDto Score(
        string name,
        double?[] predictions,
        double[] ground)
    {
        // Only include pairs where prediction exists
        var pairs = predictions
            .Zip(ground)
            .Where(p => p.First.HasValue)
            .Select(p => (pred: p.First!.Value, actual: p.Second))
            .ToList();

        if (pairs.Count == 0)
            return new SrpeMethodAccuracyDto { MethodName = name, SampleSize = 0 };

        var n = pairs.Count;
        var mae    = pairs.Average(p => Math.Abs(p.pred - p.actual));
        var rmse   = Math.Sqrt(pairs.Average(p => Math.Pow(p.pred - p.actual, 2)));

        var meanActual = pairs.Average(p => p.actual);
        var meanPred   = pairs.Average(p => p.pred);

        var cov   = pairs.Sum(p => (p.pred - meanPred) * (p.actual - meanActual)) / n;
        var sdPred   = Math.Sqrt(pairs.Sum(p => Math.Pow(p.pred - meanPred, 2)) / n);
        var sdActual = Math.Sqrt(pairs.Sum(p => Math.Pow(p.actual - meanActual, 2)) / n);

        var pearsonR = sdPred > 0 && sdActual > 0 ? cov / (sdPred * sdActual) : 0;

        // R² = 1 - SS_res / SS_tot
        var ssTot = pairs.Sum(p => Math.Pow(p.actual - meanActual, 2));
        var ssRes = pairs.Sum(p => Math.Pow(p.actual - p.pred, 2));
        var rSquared = ssTot > 0 ? 1.0 - ssRes / ssTot : 0;

        return new SrpeMethodAccuracyDto
        {
            MethodName  = name,
            SampleSize  = n,
            Mae         = Math.Round(mae, 3),
            Rmse        = Math.Round(rmse, 3),
            PearsonR    = Math.Round(pearsonR, 3),
            RSquared    = Math.Round(rSquared, 3)
        };
    }
}

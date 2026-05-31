namespace Stryde.Application.Analytics.Queries.GetSrpeAccuracy;

public class SrpeAccuracyVm
{
    /// <summary>Total sessions with athlete-reported RPE in the period.</summary>
    public int SampleSize { get; set; }

    public DateTimeOffset PeriodFrom { get; set; }
    public DateTimeOffset PeriodTo { get; set; }

    public List<SrpeMethodAccuracyDto> Methods { get; set; } = [];

    /// <summary>Method with the lowest MAE — best predictor of actual RPE.</summary>
    public string? BestMethodByMae { get; set; }
}

public class SrpeMethodAccuracyDto
{
    public string MethodName { get; set; } = string.Empty;

    /// <summary>Number of sessions where this method could produce a value.</summary>
    public int SampleSize { get; set; }

    /// <summary>Mean Absolute Error vs athlete-reported RPE.</summary>
    public double Mae { get; set; }

    /// <summary>Root Mean Squared Error.</summary>
    public double Rmse { get; set; }

    /// <summary>Pearson correlation coefficient with athlete-reported RPE.</summary>
    public double PearsonR { get; set; }

    /// <summary>Coefficient of determination (R²).</summary>
    public double RSquared { get; set; }
}

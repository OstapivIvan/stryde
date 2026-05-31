using FluentValidation;

namespace Stryde.Application.HeartRateTracking.Commands.RecordHeartRateData;

public class RecordHeartRateDataCommandValidator : AbstractValidator<RecordHeartRateDataCommand>
{
    // Absolute physiological ceiling for any human heart rate
    private const double AbsoluteMaxHr = 230;
    private const double MinExerciseHr = 30;

    public RecordHeartRateDataCommandValidator()
    {
        RuleFor(v => v.WorkoutSessionId).GreaterThan(0);

        RuleFor(v => v.PeakHeartRate)
            .InclusiveBetween(MinExerciseHr, AbsoluteMaxHr)
            .WithMessage($"Peak HR must be between {MinExerciseHr} and {AbsoluteMaxHr} bpm.");

        RuleFor(v => v.MinHeartRate)
            .InclusiveBetween(MinExerciseHr, AbsoluteMaxHr)
            .WithMessage($"Min HR must be between {MinExerciseHr} and {AbsoluteMaxHr} bpm.");

        RuleFor(v => v.AverageHeartRate)
            .InclusiveBetween(MinExerciseHr, AbsoluteMaxHr)
            .WithMessage($"Average HR must be between {MinExerciseHr} and {AbsoluteMaxHr} bpm.");

        // Logical ordering: Min ≤ Avg ≤ Peak
        RuleFor(v => v.AverageHeartRate)
            .GreaterThanOrEqualTo(v => v.MinHeartRate)
            .WithMessage("Average HR cannot be lower than Min HR.");

        RuleFor(v => v.AverageHeartRate)
            .LessThanOrEqualTo(v => v.PeakHeartRate)
            .WithMessage("Average HR cannot be higher than Peak HR.");

        RuleFor(v => v.PeakHeartRate)
            .GreaterThanOrEqualTo(v => v.MinHeartRate)
            .WithMessage("Peak HR must be greater than or equal to Min HR.");

        // Time above 85% cannot exceed a reasonable training session length
        RuleFor(v => v.TimeAbove85PercentHRmaxMinutes)
            .GreaterThanOrEqualTo(0)
            .LessThanOrEqualTo(600)
            .WithMessage("Time above 85% HRmax cannot exceed 600 minutes.");

        RuleFor(v => v.Source).IsInEnum();
    }
}

namespace Stryde.Application.UserProfiles.Commands.UpsertUserProfile;

public class UpsertUserProfileCommandValidator : AbstractValidator<UpsertUserProfileCommand>
{
    public UpsertUserProfileCommandValidator()
    {
        RuleFor(v => v.RestingHeartRate).InclusiveBetween(30, 120);
        RuleFor(v => v.MaxHeartRate).InclusiveBetween(100, 250);
        RuleFor(v => v.WeightKg).InclusiveBetween(20, 500).When(v => v.WeightKg.HasValue);
        RuleFor(v => v.HeightCm).InclusiveBetween(50, 280).When(v => v.HeightCm.HasValue);
    }
}

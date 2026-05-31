using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;

namespace Stryde.Application.UserProfiles.Commands.UpsertUserProfile;

public record UpsertUserProfileCommand : IRequest
{
    public int RestingHeartRate { get; init; }
    public int MaxHeartRate { get; init; }
    public double? WeightKg { get; init; }
    public double? HeightCm { get; init; }
    public DateOnly? DateOfBirth { get; init; }
}

public class UpsertUserProfileCommandHandler(IApplicationDbContext context, IUser user)
    : IRequestHandler<UpsertUserProfileCommand>
{
    public async Task Handle(UpsertUserProfileCommand request, CancellationToken cancellationToken)
    {
        var userId = Guard.Against.NullOrEmpty(user.Id);

        var profile = await context.UserProfiles
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        if (profile == null)
        {
            profile = new UserProfile { UserId = userId };
            context.UserProfiles.Add(profile);
        }

        profile.RestingHeartRate = request.RestingHeartRate;
        profile.MaxHeartRate = request.MaxHeartRate;
        profile.WeightKg = request.WeightKg;
        profile.HeightCm = request.HeightCm;
        profile.DateOfBirth = request.DateOfBirth;

        await context.SaveChangesAsync(cancellationToken);
    }
}

using Stryde.Application.Common.Interfaces;

namespace Stryde.Application.UserProfiles.Queries.GetUserProfile;

public record GetUserProfileQuery : IRequest<UserProfileDto>;

public class GetUserProfileQueryHandler(
    IApplicationDbContext context,
    IUser user,
    IUserLookupService userLookup,
    IMapper mapper)
    : IRequestHandler<GetUserProfileQuery, UserProfileDto?>
{
    public async Task<UserProfileDto?> Handle(GetUserProfileQuery request, CancellationToken cancellationToken)
    {
        var dto = await context.UserProfiles
            .Where(p => p.UserId == user.Id)
            .ProjectTo<UserProfileDto>(mapper.ConfigurationProvider)
            .FirstOrDefaultAsync(cancellationToken);

        if (dto is not null && user.Id is not null)
            dto.DisplayName = await userLookup.GetDisplayNameAsync(user.Id, cancellationToken);

        return dto;
    }
}

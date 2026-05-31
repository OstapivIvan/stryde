using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Entities;

namespace Stryde.Application.UserProfiles.Queries.GetUserProfile;

public class UserProfileDto : IMapFrom<UserProfile>
{
    public int Id { get; set; }
    public string? DisplayName { get; set; }
    public int RestingHeartRate { get; set; }
    public int MaxHeartRate { get; set; }
    public double? WeightKg { get; set; }
    public double? HeightCm { get; set; }
    public DateOnly? DateOfBirth { get; set; }
    public bool HasGarminConnected { get; set; }

    public void Mapping(Profile profile)
    {
        profile.CreateMap<UserProfile, UserProfileDto>()
            .ForMember(d => d.DisplayName, opt => opt.Ignore())
            .ForMember(d => d.HasGarminConnected, opt => opt.MapFrom(s => s.ExternalGarminAccessToken != null));
    }
}

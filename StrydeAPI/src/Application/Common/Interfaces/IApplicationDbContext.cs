using Stryde.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Stryde.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<UserProfile> UserProfiles { get; }

    DbSet<Workout> Workouts { get; }

    DbSet<WorkoutSession> WorkoutSessions { get; }

    DbSet<Domain.Entities.HeartRateData> HeartRateData { get; }

    DbSet<TrainingLoadMetric> TrainingLoadMetrics { get; }

    DbSet<TrainingProgram> TrainingPrograms { get; }

    DbSet<ProgramWeek> ProgramWeeks { get; }

    DbSet<ProgramDay> ProgramDays { get; }

    DbSet<ProgramTask> ProgramTasks { get; }

    DbSet<ProgramEnrollment> ProgramEnrollments { get; }

    DbSet<AutoScaleSuggestion> AutoScaleSuggestions { get; }

    DbSet<SuggestionItem> SuggestionItems { get; }

    DbSet<MlPrediction> MlPredictions { get; }

    DbSet<ActivityPost> ActivityPosts { get; }
    DbSet<PostLike> PostLikes { get; }
    DbSet<PostComment> PostComments { get; }
    DbSet<UserFollow> UserFollows { get; }
    DbSet<DirectMessage> DirectMessages { get; }
    DbSet<SocialNotification> SocialNotifications { get; }

    DbSet<Payment> Payments { get; }

    DbSet<WorkoutTrack> WorkoutTracks { get; }
    DbSet<RoutePoint> RoutePoints { get; }

    DbSet<CoachAthleteRelationship> CoachAthleteRelationships { get; }
    DbSet<CoachInvite> CoachInvites { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}

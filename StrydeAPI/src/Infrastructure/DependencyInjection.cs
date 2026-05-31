using Ardalis.GuardClauses;
using Stryde.Application.Common.Interfaces;
using Stryde.Domain.Constants;
using Stryde.Infrastructure.BackgroundJobs;
using Stryde.Infrastructure.Data;
using Stryde.Infrastructure.Data.Interceptors;
using Stryde.Infrastructure.ExternalServices.GpxImport;
using Stryde.Infrastructure.Identity;
using Stryde.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Quartz;

namespace Microsoft.Extensions.DependencyInjection;

public static class DependencyInjection
{
    public static void AddInfrastructureServices(this IHostApplicationBuilder builder)
    {
        var connectionString = builder.Configuration.GetConnectionString("StrydeDb");
        Guard.Against.Null(connectionString, message: "Connection string 'StrydeDb' not found.");

        builder.Services.AddScoped<ISaveChangesInterceptor, AuditableEntityInterceptor>();
        builder.Services.AddScoped<ISaveChangesInterceptor, DispatchDomainEventsInterceptor>();

        builder.Services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            options.AddInterceptors(sp.GetServices<ISaveChangesInterceptor>());
            options.UseNpgsql(connectionString, o => o.UseNetTopologySuite());
            options.ConfigureWarnings(warnings => warnings.Ignore(RelationalEventId.PendingModelChangesWarning));
        });

        builder.Services.AddScoped<IApplicationDbContext>(provider => provider.GetRequiredService<ApplicationDbContext>());
        builder.Services.AddScoped<ApplicationDbContextInitialiser>();

        var authBuilder = builder.Services.AddAuthentication(options =>
        {
            options.DefaultScheme = IdentityConstants.ApplicationScheme;
            options.DefaultSignInScheme = IdentityConstants.ExternalScheme;
        });
        authBuilder.AddIdentityCookies();
        authBuilder.AddBearerToken(IdentityConstants.BearerScheme, options =>
        {
            options.BearerTokenExpiration = TimeSpan.FromHours(72);
        });

        builder.Services.AddAuthorizationBuilder()
            .SetDefaultPolicy(new AuthorizationPolicyBuilder(
                    IdentityConstants.ApplicationScheme,
                    IdentityConstants.BearerScheme)
                .RequireAuthenticatedUser()
                .Build());

        builder.Services
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddSignInManager()
            .AddDefaultTokenProviders()
            .AddApiEndpoints();

        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddTransient<IIdentityService, IdentityService>();

        builder.Services.AddAuthorization(options =>
        {
            options.AddPolicy(Policies.CanPurge, policy => policy.RequireRole(Roles.Administrator));
            options.AddPolicy(Policies.IsCoach, policy =>
                policy
                    .AddAuthenticationSchemes(IdentityConstants.ApplicationScheme, IdentityConstants.BearerScheme)
                    .RequireAuthenticatedUser()
                    .RequireRole(Roles.Coach));
        });

        builder.Services.AddSingleton<ISrpeCalculationService, SrpeCalculationService>();
        builder.Services.AddScoped<IUserLookupService, UserLookupService>();
        builder.Services.AddScoped<IDataAggregatorService, DataAggregatorService>();
        builder.Services.AddScoped<IGpxImportService, GpxImportService>();

        var mlBaseUrl = builder.Configuration["MlService:BaseUrl"] ?? "http://ml-service:8000";
        builder.Services.AddHttpClient<IMlIntelligenceService, MlServiceClient>(client =>
        {
            client.BaseAddress = new Uri(mlBaseUrl);
            client.Timeout = TimeSpan.FromSeconds(10);
        });

        builder.Services.AddQuartz(q =>
        {
            q.AddJob<TrainPersonalModelsJob>(opts => opts.WithIdentity(TrainPersonalModelsJob.Key));
            q.AddTrigger(opts => opts
                .ForJob(TrainPersonalModelsJob.Key)
                .WithIdentity("train-personal-models-trigger")
                .WithCronSchedule("0 0 2 * * ?") // Daily at 02:00 UTC
                .WithDescription("Daily fitting of personal Foster→Tracker sRPE calibration models"));
        });

        builder.Services.AddQuartzHostedService(q => q.WaitForJobsToComplete = true);
    }
}

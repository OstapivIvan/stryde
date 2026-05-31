using Stryde.Infrastructure.Data;
using Microsoft.AspNetCore.Identity;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.AddKeyVaultIfConfigured();
builder.AddApplicationServices();
builder.AddInfrastructureServices();
builder.AddWebServices();

builder.Services.AddCors(options =>
{
    options.AddPolicy("MobileApp", policy =>
        policy.WithOrigins(
                  "http://localhost:8081", "http://localhost:8082", "http://localhost:19006",
                  "http://192.168.0.100:8081", "http://192.168.0.100:8082")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .SetIsOriginAllowedToAllowWildcardSubdomains()
              .AllowCredentials());
});

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    await app.InitialiseDatabaseAsync();
}
else
{
    app.UseHsts();
}

app.UseHealthChecks("/health");
if (!app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}
app.UseCors("MobileApp");

app.UseAuthentication();
app.UseAuthorization();

app.MapOpenApi();
app.UseSwaggerUI(options =>
{
    options.SwaggerEndpoint("/openapi/v1.json", "Stryde API v1");
    options.RoutePrefix = "swagger";
});

app.MapScalarApiReference(opts =>
{
    opts.Title = "Stryde API";
    opts.Theme = ScalarTheme.Kepler;
});

app.UseExceptionHandler(_ => { });

app.UseStaticFiles();

app.MapGroup("/api/auth")
    .WithTags("Auth")
    .MapIdentityApi<Stryde.Infrastructure.Identity.ApplicationUser>();

app.MapEndpoints();

app.Run();

public partial class Program { }

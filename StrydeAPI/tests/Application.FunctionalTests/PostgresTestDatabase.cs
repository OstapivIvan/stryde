using System.Data.Common;
using Stryde.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Respawn;

namespace Stryde.Application.FunctionalTests;

/// <summary>
/// PostgreSQL-based test database. Requires a running PostgreSQL instance.
/// Connection string is read from environment variable FITNESSSHARE_TEST_DB
/// or defaults to localhost with test credentials.
/// </summary>
public class PostgresTestDatabase : ITestDatabase
{
    private readonly string _connectionString;
    private Respawner? _respawner;

    public PostgresTestDatabase()
    {
        _connectionString = Environment.GetEnvironmentVariable("FITNESSSHARE_TEST_DB")
            ?? "Host=localhost;Port=5433;Database=stryde_test;Username=postgres;Password=test";
    }

    public async Task InitialiseAsync()
    {
        // Clear stale pooled connections before drop/recreate
        NpgsqlConnection.ClearAllPools();

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(_connectionString)
            .Options;

        await using var context = new ApplicationDbContext(options);
        await context.Database.EnsureDeletedAsync();
        NpgsqlConnection.ClearAllPools();
        await context.Database.EnsureCreatedAsync();

        // Initialise Respawn for fast per-test data reset (no drop/recreate)
        await using var conn = new NpgsqlConnection(_connectionString);
        await conn.OpenAsync();
        _respawner = await Respawner.CreateAsync(conn, new RespawnerOptions
        {
            DbAdapter = DbAdapter.Postgres,
            SchemasToInclude = ["public"],
        });
    }

    public DbConnection GetConnection() => new NpgsqlConnection(_connectionString);

    public string GetConnectionString() => _connectionString;

    public async Task ResetAsync()
    {
        if (_respawner is null)
        {
            await InitialiseAsync();
            return;
        }

        await using var conn = new NpgsqlConnection(_connectionString);
        await conn.OpenAsync();
        await _respawner.ResetAsync(conn);
    }

    public async Task DisposeAsync()
    {
        NpgsqlConnection.ClearAllPools();

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(_connectionString)
            .Options;

        await using var context = new ApplicationDbContext(options);
        await context.Database.EnsureDeletedAsync();
        NpgsqlConnection.ClearAllPools();
    }
}

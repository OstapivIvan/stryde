# Database Migrations

## Prerequisites
- PostgreSQL running locally or via docker-compose
- EF Core CLI: `dotnet tool install --global dotnet-ef`

## Start PostgreSQL (via Docker)
```bash
docker-compose up db -d
```

## Create Initial Migration
```bash
cd src/Web
dotnet ef migrations add InitialCreate \
  --project ../Infrastructure/Infrastructure.csproj \
  --startup-project Web.csproj \
  --output-dir ../Infrastructure/Data/Migrations
```

## Apply Migrations
```bash
dotnet ef database update \
  --project ../Infrastructure/Infrastructure.csproj \
  --startup-project Web.csproj
```

## Roll Back Last Migration
```bash
dotnet ef database update PreviousMigrationName \
  --project ../Infrastructure/Infrastructure.csproj \
  --startup-project Web.csproj
```

## Drop Database (dev only)
```bash
dotnet ef database drop \
  --project ../Infrastructure/Infrastructure.csproj \
  --startup-project Web.csproj
```

## Notes
- Migrations are applied automatically on startup in Development (`MigrateAsync()`).
- In Production, run migrations manually or via CI/CD before deploying.

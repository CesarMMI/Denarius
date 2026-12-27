---
name: scaffold-entity
description: Use when adding a new domain entity to Denarius (e.g. Account, Transaction, Wallet, Budget) that needs CRUD support across the Domain, Application, Infrastructure and WebAPI projects
---

# Scaffold Entity

## Overview

Denarius is a .NET 10 Clean Architecture solution (`Denarius.Domain` → `Denarius.Application` → `Denarius.Infrastructure` → `Denarius.WebAPI`) with a strict one-class-per-use-case pattern. Every entity repeats the same file skeleton across all four projects. `Account` (see files below) is the reference implementation, with `Category` as its twin — copy their shape, don't invent a new one.

Reference files to read before starting:
- `src/Denarius.Domain/Accounts/*`, `Shared/Entity.cs`, `Shared/DomainException.cs`
- `src/Denarius.Application/Accounts/*`, `Shared/*Exception.cs`
- `src/Denarius.Infrastructure/Persistence/Configurations/AccountConfiguration.cs`, `Repositories/AccountRepository.cs`
- `src/Denarius.WebAPI/Controllers/AccountsController.cs`, `Middleware/GlobalExceptionHandler.cs`

Domain and Application are grouped by context (`Accounts/`, `Categories/`, ...), not by kind of file; what several contexts use is in `Shared/`. In Application, each operation has its own folder. Namespaces follow the folders (`Denarius.Application.Accounts.Create`).

## Errors

Nothing catches exceptions in a controller: they reach `GlobalExceptionHandler` (registered in `Program.cs`), which maps them in `MapException` (`GlobalExceptionHandler.cs:52-60`) to a `ProblemDetails` whose `detail` is the exception message. The table is in `docs/api.md` ("Erros").

| Throw | Where | Status |
|---|---|---|
| `DomainException` (`Denarius.Domain.Shared`) | a domain rule: entity/value object validation, or a rule a use case checks against the repository (`DeleteAccountUseCase`) | 400 |
| `NotFoundException` (`Denarius.Application.Shared`) | a use case whose `GetByIdAsync` returns `null` (`UpdateAccountUseCase.cs:11-12`) | 404 |
| `AppException` (same namespace) | invalid input that is not a domain rule (`CreateTransactionBatchUseCase.cs:16`) | 400 |
| anything else | — | 500, generic message |

Messages are pt-BR (they go to the client as `detail`) and carry no financial data, since exceptions are logged (see `BatchValidationException.cs:3-6`). A new exception type or status code is a contract change (B2): ask the user first.

## Before Starting

Confirm with the user (don't guess):
1. Entity name (singular, PascalCase) and its fields (name + C# type + validation rules).
2. Which use cases are needed now. `Create`, `Update`, `Delete` and a paged `List` exist for `Account` and `Category`; there is no `GetById` use case yet.
3. Whether any field needs a Value Object (money, email, percentage, hex color, ...) — see the `add-value-object` skill.

## Layer-by-Layer

### 1. Domain (`Denarius.Domain`)

`{Entity}s/{Entity}.cs`:
- Inherits `Entity` (`Id`, `CreatedAt`, `UpdatedAt` already provided).
- Public constructor: `: base(DateTime.UtcNow)` (the base creates the `Id`), takes the value objects ready (`Name` for a name, `Color`, `Money`), which are already valid, and validates the other fields via private static `Validate*` helpers that throw `DomainException` with **pt-BR messages** (as `Transaction.ValidateDate` does). A calendar day is a `DateOnly`, never a `DateTime`.
- Private **parameterless** constructor, with no validation, for EF Core to read a saved row: it picks the constructor with the fewest parameters and fills the properties itself. Set non-nullable reference properties to `null!` in it (`Account.cs:17-22`).
- `public void Update(...)` validates every field **before assigning any**, so a refused update changes nothing (`Transaction.cs:33-46`), and calls `MarkAsUpdated()` at the end.

`{Entity}s/I{Entity}Repository.cs`:
```csharp
public interface I{Entity}Repository : IRepository<{Entity}>
{
}
```
Add custom query signatures here only if the use case needs more than the base CRUD in `IRepository<T>` (a paged `List` does: see `IAccountRepository.ListWithBalancesAsync`); the types of those queries (`AccountListQuery`, `AccountSortField`) go in the same folder. A query that sums or projects instead of giving out the entity goes in an interface of `Application` (**add-use-case**, "Before Starting").

### 2. Application (`Denarius.Application`)

`{Entity}s/{Verb}/{Verb}{Entity}Input.cs` and `{Verb}{Entity}Output.cs` — each use case has its own, even when two of them have the same fields. The output's constructor takes the entity and flattens any Value Object to its primitive (e.g. `Color` → `.HexCode`). The details are in the **add-use-case** skill (step 1).

`{Entity}s/{Verb}/I{Verb}{Entity}UseCase.cs`:
```csharp
public interface I{Verb}{Entity}UseCase : IUseCase<{Verb}{Entity}Input, Task<{Verb}{Entity}Output>>
{
}
```
`Delete` returns only `Task`, and the names of `List` are in the plural: `List{Entity}sInput` and `List{Entity}sOutput` (see the interfaces in `Accounts/*`).

`{Entity}s/{Verb}/{Verb}{Entity}UseCase.cs` — class is `internal`, interface is `public`; primary-constructor DI of `I{Entity}Repository` and `IUnitOfWork`; always ends a mutation with `await unitOfWork.SaveChangesAsync()`. A use case that loads by id throws `NotFoundException` when the repository returns `null` (see "Errors").

Register **every** new use case in `Denarius.Application/DependencyInjection.cs`:
```csharp
services.AddScoped<I{Verb}{Entity}UseCase, {Verb}{Entity}UseCase>();
```

### 3. Infrastructure (`Denarius.Infrastructure`)

`Persistence/Configurations/{Entity}Configuration.cs` — `IEntityTypeConfiguration<{Entity}>`, `ToTable("{Entity}s")`, `HasKey`, `.Property(...).HasMaxLength(...).IsRequired()` per field, `.ComplexProperty(...)` for any Value Object (see the `add-value-object` skill).

`Repositories/{Entity}Repository.cs` (a one-liner until its interface has custom queries):
```csharp
public class {Entity}Repository(DenariusDbContext context) : Repository<{Entity}>(context), I{Entity}Repository;
```

Add `public DbSet<{Entity}> {Entity}s => Set<{Entity}>();` to `DenariusDbContext`.

Register in `Denarius.Infrastructure/DependencyInjection.cs`:
```csharp
services.AddScoped<I{Entity}Repository, {Entity}Repository>();
```

Generate the migration (Infrastructure holds migrations, WebAPI is the startup project). From `back/`, in the `migrate` container, which has `dotnet-ef` (like the tests, don't build and load the project on the host; see `back/AGENTS.md`). Only `src/` is mounted there, so the migration lands in `src/Denarius.Infrastructure/Migrations`:
```bash
docker compose run --rm --no-deps migrate dotnet ef migrations add Add{Entity} --project src/Denarius.Infrastructure --startup-project src/Denarius.WebAPI
```
Don't apply it to the local database, which has the user's real data: neither `docker compose run --rm migrate` nor `docker compose up`, since both apply every pending migration to it. Check `Up()` and the rollback (B3) with a test in `Denarius.Infrastructure.Tests/Migrations`, which starts from the previous migration with rows already saved, migrates and reverts (model: `AddImportLayoutsMigrationTests`):
```bash
docker compose run --rm test --filter "FullyQualifiedName~{Migration}MigrationTests"
```
To see the API running with it, use `compose.uso.yaml`, at the root of the repository. The local database gets the migration at the delivery, after a backup and the user's approval (see `back/AGENTS.md`).

### 4. WebAPI (`Denarius.WebAPI`)

`Controllers/{Entity}sController.cs` — `[ApiController] [Route("api/[controller]")]`, primary constructor injects one use case interface per action, each action calls its use case and returns `Created`/`Ok`/`NoContent` with no `try`/`catch` (errors are the `GlobalExceptionHandler`'s, see "Errors"). Each action declares its statuses with `[ProducesResponseType]` and `[ProducesProblem]` (see the **add-use-case** skill, step 4). Follow `AccountsController.cs:23-50` exactly, including the `Created($"/api/{entity}s/{output.Id}", output)` shape.

## Checklist

| Layer | File | Notes |
|---|---|---|
| Domain | `{Entity}s/{Entity}.cs` | public ctor + private EF ctor + `Update()` |
| Domain | `{Entity}s/I{Entity}Repository.cs` | extends `IRepository<T>` |
| Application | `{Entity}s/{Verb}/{Verb}{Entity}Input.cs` | one per use case |
| Application | `{Entity}s/{Verb}/{Verb}{Entity}Output.cs` | one per use case that returns something; flattens value objects |
| Application | `{Entity}s/{Verb}/I{Verb}{Entity}UseCase.cs` + impl | `internal` impl class |
| Application | `DependencyInjection.cs` | `AddScoped` per use case |
| Infrastructure | `Persistence/Configurations/{Entity}Configuration.cs` | maxlength/required/conversions |
| Infrastructure | `Repositories/{Entity}Repository.cs` | one-liner |
| Infrastructure | `Persistence/DenariusDbContext.cs` | add `DbSet` |
| Infrastructure | `DependencyInjection.cs` | `AddScoped` repository |
| Infrastructure | migration | `dotnet ef migrations add`, in the `migrate` container; never applied to the local database |
| WebAPI | `Controllers/{Entity}sController.cs` | one action per use case |
| Tests | one project per layer in `tests/` | see Testing section below |

## Testing

Once the entity and its use cases exist, use the **write-tests** skill to cover them: validation rules and `Update()` behavior on the entity/value objects (`Denarius.Domain.Tests`), the happy path + each `DomainException`/`NotFoundException` for each use case with a mocked repository/unit of work (`Denarius.Application.Tests`), the status code of each action (`Denarius.WebAPI.Tests`), and the repository queries and the migration (`Denarius.Infrastructure.Tests`). Do this per use case as you add it, not as a single pass at the end.

## Common Mistakes

- Forgetting to register the new use case/repository in **both** `DependencyInjection.cs` files (Application and Infrastructure) — DI resolution fails at startup, not compile time.
- Skipping the private parameterless constructor: EF Core then reads rows through the public one, and a rule added later breaks the reading of older rows.
- Writing validation exception messages in English — this codebase's domain messages are pt-BR (see `Name.cs`).
- Throwing `ArgumentException` or another unmapped exception for a rule: the handler answers 500 instead of 400.
- Catching exceptions in the controller, or inventing an exception type/status code instead of asking the user (see "Errors").
- Forgetting to actually run `dotnet ef migrations add` after changing the entity/configuration.
- Trying a migration on the local database: it has real data, and a migration still under review may change it for good.

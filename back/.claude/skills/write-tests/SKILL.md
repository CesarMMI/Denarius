---
name: write-tests
description: Use when writing tests for Denarius entities, value objects, use cases or controllers, or when scaffolding a new test project for a layer that doesn't have one yet
---

# Write Tests

## Overview

Denarius uses **xUnit** + **NSubstitute**, plain `Assert.*` (no FluentAssertions). One test project per `src/` project needing coverage, mirroring its folder structure. Reference implementations — read these before writing new tests:
- `tests/Denarius.Domain.Tests/Accounts/AccountTests.cs`, `Shared/ColorTests.cs`
- `tests/Denarius.Application.Tests/Accounts/*` (`UpdateAccountUseCaseTests` has the not-found case)
- `tests/Denarius.WebAPI.Tests/Accounts/AccountsControllerTests.cs`
- `tests/Denarius.Infrastructure.Tests/Repositories/AccountRepositoryTests.cs`; for read-only queries, `Reports/ReportQueriesTests.cs` (the order is tested here, against the database, and not in the use case)

## Project Setup (only if the layer has no test project yet; all four have one today)

```bash
dotnet new xunit -o tests/Denarius.{Layer}.Tests -n Denarius.{Layer}.Tests
rm tests/Denarius.{Layer}.Tests/UnitTest1.cs
dotnet add tests/Denarius.{Layer}.Tests/Denarius.{Layer}.Tests.csproj reference src/Denarius.{Layer}/Denarius.{Layer}.csproj
dotnet add tests/Denarius.{Layer}.Tests/Denarius.{Layer}.Tests.csproj package NSubstitute
dotnet sln Denarius.slnx add tests/Denarius.{Layer}.Tests/Denarius.{Layer}.Tests.csproj --solution-folder tests
```

If the project under test has `internal` use-case implementation classes (it does, by convention — see `scaffold-entity` skill), add `[assembly: InternalsVisibleTo("Denarius.{Layer}.Tests")]` to a `src/Denarius.{Layer}/AssemblyInfo.cs` file, otherwise the test project can't construct them directly.

## Naming and Structure

- Test class: `{TypeUnderTest}Tests.cs`, placed in the same relative folder as the source file (`Categories/CategoryTests.cs` mirrors `Categories/Category.cs`).
- Test method: `MethodUnderTest_Scenario_ExpectedResult` (e.g. `Constructor_EmptyOrWhitespaceName_ThrowsDomainException`, `Execute_AccountNotFound_ThrowsNotFoundExceptionAndDoesNotPersist`).
- Use `[Theory]`/`[InlineData]` for validation edge cases (empty/whitespace/null/too-long) instead of repeating near-identical `[Fact]`s.
- Arrange/Act/Assert, no comments marking the sections — the blank lines and code shape make it obvious.

## Testing Entities and Value Objects (`Denarius.Domain.Tests`)

Cover, per entity/value object:
- Valid construction sets all fields correctly.
- Each validation rule has its own `[Theory]` (or `[Fact]` if it's a single case) proving it throws `DomainException`, asserting the pt-BR message where it matters (`AccountTests.Constructor_EmptyOrWhitespaceName_ThrowsDomainException`).
- Normalization behavior (trimming, casing) if the type does any.
- `Update(...)` methods: valid update changes fields; invalid update throws **and leaves prior state untouched** (test this explicitly, checking every field — see `TransactionTests.Update_OneInvalidField_KeepsTheWholeTransaction`).
- Value Object equality: same normalized value → equal by `Equals` and by `==`; different value → different (see `ColorTests`).

## Testing Use Cases (`Denarius.Application.Tests`)

Pattern (see `UpdateAccountUseCaseTests`):
```csharp
public class {Verb}{Entity}UseCaseTests
{
    private readonly I{Entity}Repository _repository = Substitute.For<I{Entity}Repository>();
    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly I{Verb}{Entity}UseCase _useCase;

    public {Verb}{Entity}UseCaseTests()
    {
        _useCase = new {Verb}{Entity}UseCase(_repository, _unitOfWork);
    }

    // one [Fact] for the happy path: asserts the output shape AND
    // asserts the repository/unitOfWork calls with .Received(1); an update has no repository call to check,
    // so it asserts the new state of the entity that GetByIdAsync returned
    // one [Fact] per failure (DomainException for a rule, NotFoundException for a missing id):
    // asserts the exception type (and message) AND that the repository/unitOfWork were NOT called, via .DidNotReceive()
}
```

Always assert both sides of a mutation: the output value **and** that persistence was (or wasn't) triggered. A test that only checks the output can pass even if `SaveChangesAsync()` was never called.

With a fake repository, nothing proves that an update reaches the database. Every `Update{Entity}UseCase` also has a case in `Denarius.Infrastructure.Tests/Persistence/EditedColumnsTests.cs`, which runs the real use case and checks the columns written and the row saved.

## Testing Controllers (`Denarius.WebAPI.Tests`)

Integration tests through `TestServer`: the host registers fake use cases plus `GlobalExceptionHandler` and `AddProblemDetails`, as `Program.cs` does (`AccountsControllerTests.CreateHostAsync`, `AccountsControllerTests.cs:33-67`). Its `AddControllers` calls `UseCamelCaseRoutes().UseCamelCaseQueries()`, also as in `Program.cs`: without them the routes and the names of the query string are not those of the API. A test that checks the text of an invalid JSON body also needs `UseFixedJsonErrors()`; `Binding/InvalidJsonBodyTests.cs` already covers every endpoint with a body, new ones included. Cover each action's success status and, with a fake that throws `DomainException` or `NotFoundException`, the 400/404 and the `ProblemDetails.Detail` (`Create_UseCaseThrowsDomainException_Returns400`, `Update_UnknownAccount_Returns404`). The mapping itself is covered once, in `Middleware/GlobalExceptionHandlerTests.cs`. The statuses each endpoint declares are in `OpenApi/OpenApiDocumentTests.cs`: a new endpoint adds its line to `Responses_AreTheStatusesOfTheEndpoint`.

## Running Tests

From `back/`, in the `test` container (see `back/AGENTS.md`: some machines block freshly built test DLLs on the host, so don't run `dotnet test` there). Docker must be running: the Infrastructure tests start PostgreSQL through Testcontainers. Extra arguments go to `dotnet test`.

```bash
docker compose run --rm test --filter "FullyQualifiedName~CategoryTests"   # while iterating
docker compose run --rm test                                               # before finishing: the four suites
```

## Common Mistakes

- Forgetting `InternalsVisibleTo` when the type under test is `internal` — compile error, not a helpful test failure.
- Only asserting the return value of a use case and skipping `Received()`/`DidNotReceive()` checks on the repository/unit of work.
- Adding FluentAssertions or another assertion library — this project sticks to plain xUnit `Assert`.
- One giant `[Fact]` covering multiple validation rules instead of one `[Theory]`/`[Fact]` per rule — makes failures ambiguous.

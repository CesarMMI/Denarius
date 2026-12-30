---
name: add-use-case
description: Use when adding a single new operation (Update, Delete, GetById, List, or a custom action) to a Denarius entity whose Domain and Infrastructure layers already exist
---

# Add Use Case

## Overview

Narrower slice of `scaffold-entity` for when the entity already has its Domain/Infrastructure plumbing (repository, EF configuration, DbSet) and you're only adding one more Application-layer operation plus its WebAPI endpoint. Reference implementation: the `Account` use cases (`Create`, `Update`, `Delete`, `List`) — read `src/Denarius.Application/Accounts/*` and `src/Denarius.WebAPI/Controllers/AccountsController.cs` first. Errors follow the table in `scaffold-entity` ("Errors"): `DomainException` → 400, `NotFoundException` → 404, `AppException` → 400, mapped by `GlobalExceptionHandler`.

## Before Starting

- If the operation targets one entity by id (`GetById`, `Update`, `Delete`), a missing id throws `NotFoundException` with a pt-BR message, as in `UpdateAccountUseCase.cs:11-12`. Any other exception type or status code is a contract change: ask the user.
- If the input references **another** entity by id, check it with `EnsureExistsAsync` (`Application/Shared/ExistenceChecks.cs`; add an overload for a new entity), which asks the database only whether the row exists. An empty id of a required reference goes to the entity, which rejects it as missing (400): see `TransactionReferences.cs`.
- If the operation writes in more than one step (an `ExecuteDeleteAsync` or `ExecuteUpdateAsync` in a repository, which are saved at once, plus a `SaveChangesAsync`), run all of it inside `IUnitOfWork.ExecuteInTransactionAsync`, so that a failure undoes everything. A single `SaveChangesAsync` is already atomic and needs none. What the operation checks before writing is read inside the transaction, after a row lock when another request could change it (`DeleteAccountUseCase`, `AccountRepository.LockForDeletionAsync`). A deletion that may move rows to another entity takes its locks through `DeletionLock`, which keeps their order in one place; the repository only gives its fixed SQL.
- If the operation is a list or a report, its query does not go in the entity's repository, which keeps what writing needs: declare it in an interface of `Application` and implement it in `Infrastructure/Queries`. The interface stays in the folder of the operation (`Accounts/List/IAccountQueries.cs`), or at the root of the context when several operations use it (`Reports/IReportQueries.cs`), with a record for what it asks (`AccountListQuery`, with the enums of the input) and for each result that is not the entity (`AccountBalances`). The query also does the filtering, the sums, the ordering and the paging; the use case keeps the order it receives.
- If the operation mutates the entity, check whether `{Entity}.cs` already exposes a method for it (e.g. `Update(...)`). If not, add that domain method first — use cases should not mutate entity state directly, they call entity methods.

## Steps

1. **Input/Output records**, in `Application/{Entity}s/{Verb}/`, next to the use case. Each use case has its own: never share one between operations, even when the fields are the same today (`CreateAccountOutput` and `UpdateAccountOutput`), because a change for one would change the JSON of the other.
   - `{Verb}{Entity}Input.cs`: also when it is only an id (`DeleteAccountInput`). With an id and a body, the id is a `[JsonIgnore]` property that the controller fills from the route (`UpdateAccountInput`).
   - A text that the domain requires is a `string` with no attribute: a missing one reaches the value object as null and is refused with its message (`Name`, `Color`, `Description`). `[property: JsonRequired]` is only for a part of a bigger object that no rule would refuse (`ImportReadingInput`).
   - A day in a query string is a `DateOnly?` (`DateRef`, read by `DayModelBinder`). The message of a `[Range]` comes from `ValidationMessageProvider`: do not write one.
   - The input of a query string (`List`, reports) has `init` properties with their defaults and no constructor, because the endpoint binds it with `[FromQuery]`; a paged one inherits `PageInput` (`ListAccountsInput`). An enum in it (the `orderBy`) has the `JsonStringEnumConverter` and the camelCase names (`AccountOrderField`): without them, the OpenAPI shows it as a number.
   - `{Verb}{Entity}Output.cs`: unless the operation returns nothing. A `List` returns `List{Entity}sOutput`, a `PagedOutput` of `List{Entity}sItemOutput`, both in the same file (`ListAccountsOutput.cs`).
   - Only a type that is a **part** of the input or output of several operations stays at the root of the context (`ImportReadingInput`).

2. **Use case interface + implementation** in `Application/{Entity}s/{Verb}/`:
   ```csharp
   // Task instead of Task<...> when it returns nothing
   public interface I{Verb}{Entity}UseCase : IUseCase<{Verb}{Entity}Input, Task<{Verb}{Entity}Output>>
   {
   }

   internal class {Verb}{Entity}UseCase(I{Entity}Repository repository, IUnitOfWork unitOfWork) : I{Verb}{Entity}UseCase
   {
       public async Task<{Verb}{Entity}Output> Execute({Verb}{Entity}Input input)
       {
           // fetch via repository.GetByIdAsync when the op targets one entity: ?? throw new NotFoundException("...")
           // a rule checked against the repository throws DomainException (DeleteAccountUseCase)
           // mutate via the entity's own method, never by setting properties directly; the loaded entity is tracked, so the
           // repository has no Update: SaveChangesAsync writes the columns that changed
           // await unitOfWork.SaveChangesAsync() for any mutation (Create/Update/Delete) — skip for pure reads (GetById/List)
           // a List takes only I{Entity}Queries in the constructor (ListAccountsUseCase)
       }
   }
   ```
   Interface is `public`, implementation class is `internal` — matches every existing use case.

3. **Register in `Denarius.Application/DependencyInjection.cs`**:
   ```csharp
   services.AddScoped<I{Verb}{Entity}UseCase, {Verb}{Entity}UseCase>();
   ```
   A list or a report also needs its query registered, in `Denarius.Infrastructure/DependencyInjection.cs`:
   ```csharp
   services.AddScoped<I{Entity}Queries, {Entity}Queries>();
   ```

4. **Controller action** in `Controllers/{Entity}sController.cs`:
   - Add the new use case interface to the primary constructor parameter list.
   - Add an action following the existing HTTP-verb convention (`[HttpGet("{id}")]`, `[HttpPut("{id}")]`, `[HttpDelete("{id}")]`, `[HttpGet]` for list).
   - Take the input whole: `[FromBody]` or `[FromQuery] {Verb}{Entity}Input input`. The id of the route goes in with `input with { Id = id }` or `new Delete{Entity}Input(id)`. The names in the query string come out in camelCase (`CamelCaseQueryMetadataProvider`), and the defaults go to the OpenAPI (`QueryDefaultsTransformer`).
   - Call the use case and return `Ok`/`NoContent`/`Created`, with no `try`/`catch`: exceptions go to `GlobalExceptionHandler` (see `AccountsController.cs:32-50`).
   - Declare every status the action answers with, which is what the OpenAPI shows: the success with `[ProducesResponseType]` (200, 201 or 204; `ActionResult<T>` already gives the body) and each error with `[ProducesProblem]`: 400 always, 404 when it looks something up by id, 413 when it has a `[RequestSizeLimit]`. Declaring nothing leaves a lone 200.

## Testing

After wiring the use case, use the **write-tests** skill to add a `{Verb}{Entity}UseCaseTests` covering: the happy path (output shape + `Received(1)` on the repository call, or the new state of the loaded entity on an update, and on `SaveChangesAsync`), and one case per `DomainException`/`NotFoundException` (`DidNotReceive()` on persistence calls). With `ExecuteInTransactionAsync`, the substitute has to run the work it receives (`DeleteAccountUseCaseTests`), and the all-or-nothing and the locks are tested against the database (`DeleteWithTransactionsTests`). Add the action's status codes (success, 400, 404) to `{Entity}sControllerTests` in `Denarius.WebAPI.Tests`, and the line of the endpoint to `OpenApiDocumentTests.Responses_AreTheStatusesOfTheEndpoint`. If the entity gained a new method (e.g. `Update`) to support this use case, cover it in `Denarius.Domain.Tests` too, and add the update to `EditedColumnsTests` (see **write-tests**).

## Common Mistakes

- Forgetting the `AddScoped` registration — the app builds fine and fails at runtime DI resolution.
- Mutating entity properties directly from the use case instead of calling an `Update`-style method on the entity (breaks the validation-lives-in-the-entity convention).
- Skipping `SaveChangesAsync()` on a mutating use case, or calling it unnecessarily on a read-only one.
- Returning or receiving the record of another operation because the fields match today.

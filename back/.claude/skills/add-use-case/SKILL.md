---
name: add-use-case
description: Use when adding a single new operation (Update, Delete, GetById, List, or a custom action) to a Denarius entity whose Domain and Infrastructure layers already exist
---

# Add Use Case

## Overview

Narrower slice of `scaffold-entity` for when the entity already has its Domain/Infrastructure plumbing (repository, EF configuration, DbSet) and you're only adding one more Application-layer operation plus its WebAPI endpoint. Reference implementation: the `Account` use cases (`Create`, `Update`, `Delete`, `List`) — read `src/Denarius.Application/Accounts/*` and `src/Denarius.WebAPI/Controllers/AccountsController.cs` first. Errors follow the table in `scaffold-entity` ("Errors"): `DomainException` → 400, `NotFoundException` → 404, `AppException` → 400, mapped by `GlobalExceptionHandler`.

## Before Starting

- If the operation targets one entity by id (`GetById`, `Update`, `Delete`), a missing id throws `NotFoundException` with a pt-BR message, as in `UpdateAccountUseCase.cs:12-13`. Any other exception type or status code is a contract change: ask the user.
- If the input references **another** entity by id, check it with `EnsureExistsAsync` (`Application/Shared/ExistenceChecks.cs`; add an overload for a new entity), which asks the database only whether the row exists. An empty id of a required reference goes to the entity, which rejects it as missing (400): see `TransactionReferences.cs`.
- If the operation mutates the entity, check whether `{Entity}.cs` already exposes a method for it (e.g. `Update(...)`). If not, add that domain method first — use cases should not mutate entity state directly, they call entity methods.

## Steps

1. **Input/Output records**: the input in `Application/{Entity}s/{Verb}/`, next to the use case, and an output shared by several operations in `Application/{Entity}s/`:
   - Only add an `{Verb}{Entity}Input.cs` if the operation takes parameters beyond an id (an id-only input is just a `Guid`, as in `IDeleteAccountUseCase`; an id plus a body is a tuple, `(Guid Id, Update{Entity}Input Input)`, as in `IUpdateAccountUseCase`).
   - Reuse the existing `{Entity}Output.cs` for the return shape; don't create a new output record unless the operation returns a genuinely different shape (e.g. `List` returns `PagedOutput<{Entity}Output>`, still the same record).

2. **Use case interface + implementation** in `Application/{Entity}s/{Verb}/`:
   ```csharp
   public interface I{Verb}{Entity}UseCase : IUseCase<TInput, TOutput>
   {
   }

   internal class {Verb}{Entity}UseCase(I{Entity}Repository repository, IUnitOfWork unitOfWork) : I{Verb}{Entity}UseCase
   {
       public async Task<...> Execute(TInput input)
       {
           // fetch via repository.GetByIdAsync when the op targets one entity: ?? throw new NotFoundException("...")
           // a rule checked against the repository throws DomainException (DeleteAccountUseCase)
           // mutate via the entity's own method, never by setting properties directly
           // await unitOfWork.SaveChangesAsync() for any mutation (Create/Update/Delete) — skip for pure reads (GetById/List)
       }
   }
   ```
   Interface is `public`, implementation class is `internal` — matches every existing use case.

3. **Register in `Denarius.Application/DependencyInjection.cs`**:
   ```csharp
   services.AddScoped<I{Verb}{Entity}UseCase, {Verb}{Entity}UseCase>();
   ```

4. **Controller action** in `Controllers/{Entity}sController.cs`:
   - Add the new use case interface to the primary constructor parameter list.
   - Add an action following the existing HTTP-verb convention (`[HttpGet("{id}")]`, `[HttpPut("{id}")]`, `[HttpDelete("{id}")]`, `[HttpGet]` for list).
   - Call the use case and return `Ok`/`NoContent`/`Created`, with no `try`/`catch`: exceptions go to `GlobalExceptionHandler` (see `AccountsController.cs:38-50`).

## Testing

After wiring the use case, use the **write-tests** skill to add a `{Verb}{Entity}UseCaseTests` covering: the happy path (output shape + `Received(1)` on the repository call and `SaveChangesAsync`), and one case per `DomainException`/`NotFoundException` (`DidNotReceive()` on persistence calls). Add the action's status codes (success, 400, 404) to `{Entity}sControllerTests` in `Denarius.WebAPI.Tests`. If the entity gained a new method (e.g. `Update`) to support this use case, cover it in `Denarius.Domain.Tests` too.

## Common Mistakes

- Forgetting the `AddScoped` registration — the app builds fine and fails at runtime DI resolution.
- Mutating entity properties directly from the use case instead of calling an `Update`-style method on the entity (breaks the validation-lives-in-the-entity convention).
- Skipping `SaveChangesAsync()` on a mutating use case, or calling it unnecessarily on a read-only one.
- Inventing a new Output/Input record shape when the existing `{Entity}Output` already fits.

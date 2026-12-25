---
name: add-value-object
description: Use when introducing a new Value Object in Denarius.Domain (e.g. Money, Email, Percentage) that needs input validation and value-based equality
---

# Add Value Object

## Overview

Reference implementation: `src/Denarius.Domain/Shared/Money.cs` (and `Color.cs`, for a value normalized with a `[GeneratedRegex]`). Use this whenever a domain field is more than a bare primitive — it has validation rules, normalization, or should compare by value instead of reference.

## Steps

1. **`sealed record`** in the folder of its context (`Domain/{Context}/{Name}.cs`), or in `Domain/Shared/` when several contexts use it. The record gives equality by value (`Equals`, `==` and `GetHashCode`), so don't write it by hand. Mark `partial` only if using `[GeneratedRegex]` like `Color` does.

2. **Constructor validates and normalizes**, throwing `DomainException` (`Denarius.Domain.Shared`, mapped to 400 by the `GlobalExceptionHandler`) with a **pt-BR message** on invalid input (match `Color`'s tone, `Color.cs:12-18`). Store only the normalized value.

3. **Get-only properties** (`{ get; }`, not `{ get; init; }`): with `init`, a `with` expression would create an invalid value without going through the constructor. Every property takes part in the equality.

   **Private parameterless constructor**, with no validation, for EF Core to read a saved value (`Money.cs`): without it, a rule added later breaks the reading of older rows.

   **`TryCreate`**, only when a caller needs the reason without an exception, as the file reading does with `Money` and `Description`. The constructor and `TryCreate` share one private method that finds the error, so the rule is written once.

4. **Override `ToString()`** if the value object commonly needs to round-trip to a string (e.g. for output DTOs or EF conversions).

5. **Wire it into an entity**: the entity's constructor/`Update` method takes the Value Object type directly (not the raw primitive) — validation happens once, at construction of the Value Object, not re-validated by the entity.

6. **EF Core mapping**: in the entity's `IEntityTypeConfiguration`, use `builder.ComplexProperty(e => e.{Property}, v => v.Property(x => x.{Primitive}).HasColumnName("{Property}")...)` plus the precision or max length (see `Value` in `TransactionConfiguration.cs`). Queries then use the primitive (`t.Value.Amount`), and filters, sums and ordering run in the database. A `HasConversion(...)`, as `Color` still has, only serves a value that is never filtered, summed or ordered by. In the entity's private constructor, set the property to `null!`.

   Exception: EF Core 10 throws "Sequence contains more than one element" when it queries a complex property of an entity mapped with a table per type. There, use `OwnsOne` with a required navigation (see `Name` in `ImportLayoutConfiguration.cs`), and never share one instance between two entities.

7. **Application layer boundary**: Input/Output records still use the raw primitive type (`string`, not the Value Object) — the use case constructs the Value Object from the primitive, and the Output record flattens it back (see `CreateCategoryInput.Color: string` and `CreateCategoryOutput.Color: string` around `new Color(input.Color)` / `category.Color.HexCode`).

## Testing

Use the **write-tests** skill to add a `{Name}Tests` in `Denarius.Domain.Tests`: valid input normalizes as expected (use `[Theory]`/`[InlineData]` for the different accepted formats), invalid input throws `DomainException` per rule, and equality holds for two instances built from different-but-equivalent raw input.

## Common Mistakes

- Validating the same rule again in the entity or the use case — validation belongs solely in the Value Object constructor.
- Using a positional record (`record Name(string Value)`) or `init` properties, which let an unvalidated value in through `with`.
- Holding a collection in the record: its equality compares the reference, not the items.
- Exposing the Value Object type directly on Input/Output records instead of its primitive form, coupling the API contract to the domain type.
- Mapping with `.HasConversion(...)` a value that queries filter, sum or order by: EF cannot translate it to SQL.

---
name: add-value-object
description: Use when introducing a new Value Object in Denarius.Domain (e.g. Money, Email, Percentage) that needs input validation and value-based equality
---

# Add Value Object

## Overview

Reference implementation: `src/Denarius.Domain/Shared/Color.cs`. Use this whenever a domain field is more than a bare primitive — it has validation rules, normalization, or should compare by value instead of reference.

## Steps

1. **`sealed record`** in the folder of its context (`Domain/{Context}/{Name}.cs`), or in `Domain/Shared/` when several contexts use it. The record gives equality by value (`Equals`, `==` and `GetHashCode`), so don't write it by hand. Mark `partial` only if using `[GeneratedRegex]` like `Color` does.

2. **Constructor validates and normalizes**, throwing `DomainException` (`Denarius.Domain.Shared`, mapped to 400 by the `GlobalExceptionHandler`) with a **pt-BR message** on invalid input (match `Color`'s tone, `Color.cs:12-18`). Store only the normalized value.

3. **Get-only properties** (`{ get; }`, not `{ get; init; }`): with `init`, a `with` expression would create an invalid value without going through the constructor. Every property takes part in the equality.

4. **Override `ToString()`** if the value object commonly needs to round-trip to a string (e.g. for output DTOs or EF conversions).

5. **Wire it into an entity**: the entity's constructor/`Update` method takes the Value Object type directly (not the raw primitive) — validation happens once, at construction of the Value Object, not re-validated by the entity.

6. **EF Core mapping**: in the entity's `IEntityTypeConfiguration`, use `.HasConversion(vo => vo.PrimitiveValue, primitive => new {Name}(primitive))` (see `CategoryConfiguration.cs`'s `Color` mapping) plus `.HasMaxLength(...)` matching the column width.

7. **Application layer boundary**: Input/Output records still use the raw primitive type (`string`, not the Value Object) — the use case constructs the Value Object from the primitive, and the Output record flattens it back (see `CreateCategoryInput.Color: string` and `CategoryOutput.Color: string` around `new Color(input.Color)` / `category.Color.HexCode`).

## Testing

Use the **write-tests** skill to add a `{Name}Tests` in `Denarius.Domain.Tests`: valid input normalizes as expected (use `[Theory]`/`[InlineData]` for the different accepted formats), invalid input throws `DomainException` per rule, and equality holds for two instances built from different-but-equivalent raw input.

## Common Mistakes

- Validating the same rule again in the entity or the use case — validation belongs solely in the Value Object constructor.
- Using a positional record (`record Name(string Value)`) or `init` properties, which let an unvalidated value in through `with`.
- Holding a collection in the record: its equality compares the reference, not the items.
- Exposing the Value Object type directly on Input/Output records instead of its primitive form, coupling the API contract to the domain type.
- Forgetting the `.HasConversion(...)` in the EF configuration, which leaves EF unable to map the type to a column.

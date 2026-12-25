namespace Denarius.Application.Shared;

/// <summary>One page of a list: its items, in order, and how many items meet the filters across every page.</summary>
public abstract record PagedOutput<T>(IReadOnlyList<T> Items, int Total);

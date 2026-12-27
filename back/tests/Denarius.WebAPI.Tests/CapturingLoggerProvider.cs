using Microsoft.Extensions.Logging;

namespace Denarius.WebAPI.Tests;

public sealed record LogEntry(LogLevel Level, string Text);

/// <summary>Keeps what the API logs: the message, the state (its properties are the arguments of the message) and the whole exception.</summary>
public sealed class CapturingLoggerProvider : ILoggerProvider
{
    private readonly List<LogEntry> _entries = [];

    public IReadOnlyList<LogEntry> Entries { get { lock (_entries) return _entries.ToList(); } }

    public string Text => string.Join("\n", Entries.Select(e => e.Text));

    public ILogger CreateLogger(string categoryName) => new CapturingLogger(this);

    public void Dispose()
    {
    }

    private sealed class CapturingLogger(CapturingLoggerProvider provider) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            var entry = new LogEntry(logLevel, $"{formatter(state, exception)} {state} {exception}");
            lock (provider._entries)
                provider._entries.Add(entry);
        }
    }
}

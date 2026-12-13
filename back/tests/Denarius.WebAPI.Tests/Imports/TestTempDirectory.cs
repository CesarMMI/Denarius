using System.Runtime.CompilerServices;

namespace Denarius.WebAPI.Tests.Imports;

/// <summary>
/// Points the ASP.NET temporary folder (<c>ASPNETCORE_TEMP</c>, read once per process) to a folder of the tests, so that a test can tell
/// whether something of an upload went to the disk. Runs before any test, as the folder is chosen when ASP.NET first uses it.
/// </summary>
internal static class TestTempDirectory
{
    public static string Path { get; private set; } = "";

    [ModuleInitializer]
    internal static void Initialize()
    {
        Path = System.IO.Path.Combine(System.IO.Path.GetTempPath(), $"denarius-webapi-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path);
        Environment.SetEnvironmentVariable("ASPNETCORE_TEMP", Path);
        AppDomain.CurrentDomain.ProcessExit += (_, _) =>
        {
            try { Directory.Delete(Path, recursive: true); } catch (IOException) { }
        };
    }

    /// <summary>Everything in the folder, files and folders: empty when nothing went to the disk.</summary>
    public static string[] Entries() => Directory.EnumerateFileSystemEntries(Path, "*", SearchOption.AllDirectories).ToArray();
}

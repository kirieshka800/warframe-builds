namespace WarframeBuilds.ViewModels;

public sealed class ContentReportRow
{
    public int Id { get; set; }
    public string Kind { get; set; } = "";
    public int TargetId { get; set; }
    public string TargetTitle { get; set; } = "";
    public string? AuthorId { get; set; }
    public string Reason { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public string? Decision { get; set; }

    public string TargetPath => Kind == "build" ? $"/Builds/Details/{TargetId}" : $"/Guides/Details/{TargetId}";
}

public sealed record ReportForm(string Kind, int Id);

public sealed record MyReportsPage(int Score, List<ContentReportRow> Reports);

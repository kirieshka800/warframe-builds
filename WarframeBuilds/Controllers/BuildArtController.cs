using System.Net;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;

namespace WarframeBuilds.Controllers;

public sealed partial class BuildArtController(IHttpClientFactory clients) : Controller
{
    private const string Source = "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/img/";

    [HttpGet("/Builds/Art/{fileName}", Name = "BuildEquipmentArt")]
    public async Task<IActionResult> GetArt(string fileName, CancellationToken cancellationToken)
    {
        if (!ImageFileName().IsMatch(fileName))
            return NotFound();

        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(8);
        client.MaxResponseContentBufferSize = 3 * 1024 * 1024;
        try
        {
            using var upstream = await client.GetAsync(Source + Uri.EscapeDataString(fileName), cancellationToken);
            if (upstream.StatusCode == HttpStatusCode.NotFound)
                return NotFound();

            var mediaType = upstream.Content.Headers.ContentType?.MediaType;
            if (!upstream.IsSuccessStatusCode || mediaType is not ("image/png" or "image/jpeg" or "image/webp" or "image/gif"))
                return StatusCode(StatusCodes.Status502BadGateway);

            var bytes = await upstream.Content.ReadAsByteArrayAsync(cancellationToken);
            if (bytes.Length == 0)
                return StatusCode(StatusCodes.Status502BadGateway);

            Response.Headers.CacheControl = "public, max-age=86400";
            return File(bytes, mediaType);
        }
        catch (HttpRequestException)
        {
            return StatusCode(StatusCodes.Status502BadGateway);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return StatusCode(StatusCodes.Status504GatewayTimeout);
        }
    }

    [GeneratedRegex(@"\A[a-z0-9][a-z0-9._ -]{0,180}\.(png|jpe?g|webp|gif)\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ImageFileName();
}

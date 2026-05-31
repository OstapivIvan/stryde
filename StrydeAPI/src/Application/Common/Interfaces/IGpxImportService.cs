using Stryde.Application.Common.Models;
using Stryde.Domain.Enums;

namespace Stryde.Application.Common.Interfaces;

/// <summary>
/// Parses GPX 1.1, TCX, and binary FIT files uploaded by the user and returns normalised
/// tracker data that can be fed directly into the data-aggregation pipeline.
/// No external API or OAuth required — works from raw file bytes.
/// </summary>
public interface IGpxImportService
{
    /// <summary>
    /// Parse a GPX or TCX (XML) stream and return normalised activity data.
    /// </summary>
    NormalizedTrackerData? ParseGpx(string userId, Stream stream, WorkoutType hint = WorkoutType.Other);

    /// <summary>
    /// Auto-detect the file format from the file extension and parse accordingly.
    /// Supports .gpx, .tcx (XML) and .fit (binary Garmin).
    /// </summary>
    /// <param name="userId">The authenticated user's identity ID.</param>
    /// <param name="stream">Readable file stream.</param>
    /// <param name="fileName">Original file name — used to detect .fit vs XML formats.</param>
    /// <param name="hint">Workout-type hint; overridden by metadata in the file when possible.</param>
    /// <returns>Normalised tracker data, or <c>null</c> if the format is unsupported or parsing fails.</returns>
    NormalizedTrackerData? ParseActivityFile(string userId, Stream stream, string fileName, WorkoutType hint = WorkoutType.Other);
}

using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using NUnit.Framework;
using Shouldly;
using Stryde.Domain.Enums;
using Stryde.Infrastructure.ExternalServices.GpxImport;

namespace Stryde.Application.UnitTests.Services;

/// <summary>
/// Unit tests for GpxImportService (GPX, TCX) and FitDecoder (FIT binary).
///
/// All test files are generated in-memory — no disk I/O, no external dependencies.
/// </summary>
[TestFixture]
public class ActivityFileImportTests
{
    private GpxImportService _sut = null!;
    private const string UserId = "test-user-42";

    [SetUp]
    public void SetUp()
        => _sut = new GpxImportService(NullLogger<GpxImportService>.Instance);

    // ═══════════════════════════════════════════════════════════════════════════
    // GPX 1.1 tests
    // ═══════════════════════════════════════════════════════════════════════════

    [Test]
    public void ParseActivityFile_ValidGpx_ReturnsNormalizedData()
    {
        using var stream = MakeGpxStream(
            startIso: "2024-06-01T08:00:00Z",
            durationSeconds: 3600,
            pointCount: 10,
            withHr: true);

        var result = _sut.ParseActivityFile(UserId, stream, "activity.gpx");

        result.ShouldNotBeNull();
        result!.UserId.ShouldBe(UserId);
        result.DurationMinutes.ShouldBeInRange(55, 65);
        result.AverageHeartRate.ShouldNotBeNull();
        result.AverageHeartRate!.Value.ShouldBeInRange(140.0, 160.0);
        result.RouteJson.ShouldNotBeNullOrEmpty();
        result.DistanceMeters!.Value.ShouldBeGreaterThan(0);
    }

    [Test]
    public void ParseActivityFile_GpxNoHeartRate_StillReturnsRoute()
    {
        using var stream = MakeGpxStream(
            startIso: "2024-06-01T08:00:00Z",
            durationSeconds: 1800,
            pointCount: 5,
            withHr: false);

        var result = _sut.ParseActivityFile(UserId, stream, "run.gpx");

        result.ShouldNotBeNull();
        result!.AverageHeartRate.ShouldBeNull();
        result.RouteJson.ShouldNotBeNullOrEmpty();
    }

    [Test]
    public void ParseActivityFile_GpxSinglePoint_ReturnsMinimalEntry()
    {
        // A single track point: parser still returns data but route is trivial (1 point = no real path)
        using var stream = MakeGpxStream("2024-06-01T08:00:00Z", 0, 1, false);
        var result = _sut.ParseActivityFile(UserId, stream, "single.gpx");
        // Parser uses max(1, elapsed) so DurationMinutes = 1; DistanceMeters = 0
        result.ShouldNotBeNull();
        result!.DurationMinutes.ShouldBe(1);
        // Single point → no Haversine segments → DistanceMeters not computed
        result.DistanceMeters.ShouldBeNull();
    }

    [Test]
    public void ParseActivityFile_GpxTypeHint_IsPreserved()
    {
        using var stream = MakeGpxStream("2024-06-01T07:00:00Z", 2700, 6, false);
        var result = _sut.ParseActivityFile(UserId, stream, "ride.gpx", WorkoutType.Cycling);
        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Cycling);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // TCX tests
    // ═══════════════════════════════════════════════════════════════════════════

    [Test]
    public void ParseActivityFile_ValidTcx_ReturnsNormalizedData()
    {
        using var stream = MakeTcxStream(
            startIso: "2024-06-01T09:00:00Z",
            durationSeconds: 2700,
            pointCount: 8,
            sport: "Running",
            withHr: true);

        var result = _sut.ParseActivityFile(UserId, stream, "garmin_export.tcx");

        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Running);
        result.DurationMinutes.ShouldBeInRange(40, 50);
        result.AverageHeartRate.ShouldNotBeNull();
        result.RouteJson.ShouldNotBeNullOrEmpty();
    }

    [Test]
    public void ParseActivityFile_TcxCycling_MapsWorkoutTypeCorrectly()
    {
        using var stream = MakeTcxStream(
            startIso: "2024-06-01T06:00:00Z",
            durationSeconds: 5400,
            pointCount: 10,
            sport: "Biking",
            withHr: false);

        var result = _sut.ParseActivityFile(UserId, stream, "bike_ride.tcx");

        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Cycling);
    }

    [Test]
    public void ParseActivityFile_TcxNoPoints_ReturnsNull()
    {
        var xml = """
            <?xml version="1.0"?>
            <TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
              <Activities><Activity Sport="Running"><Lap StartTime="2024-06-01T09:00:00Z">
              <Track></Track>
              </Lap></Activity></Activities>
            </TrainingCenterDatabase>
            """;
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(xml));
        _sut.ParseActivityFile(UserId, stream, "empty.tcx").ShouldBeNull();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // FIT binary tests
    // ═══════════════════════════════════════════════════════════════════════════

    [Test]
    public void ParseActivityFile_ValidFit_ReturnsNormalizedData()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 1, 8, 0, 0, TimeSpan.Zero),
            durationSeconds: 3600,
            recordCount: 10,
            sport: FitSport.Running,
            avgHr: 155,
            maxHr: 178,
            minHr: 130,
            includeGps: true);

        var result = _sut.ParseActivityFile(UserId, stream, "morning_run.fit");

        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Running);
        result.DurationMinutes.ShouldBeInRange(55, 65);
        result.AverageHeartRate.ShouldBe(155.0);
        result.PeakHeartRate.ShouldBe(178.0);
        result.MinHeartRate.ShouldBe(130.0);
        result.TimeAbove85PercentHRmaxMinutes.ShouldNotBeNull();
        result.DistanceMeters!.Value.ShouldBeGreaterThan(0);
    }

    [Test]
    public void ParseActivityFile_FitCycling_MapsWorkoutTypeCorrectly()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 1, 7, 0, 0, TimeSpan.Zero),
            durationSeconds: 5400,
            recordCount: 6,
            sport: FitSport.Cycling,
            avgHr: 140, maxHr: 165, minHr: 110,
            includeGps: false);

        var result = _sut.ParseActivityFile(UserId, stream, "bike.fit");

        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Cycling);
    }

    [Test]
    public void ParseActivityFile_FitNoGps_RouteJsonIsNull()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 2, 10, 0, 0, TimeSpan.Zero),
            durationSeconds: 1800,
            recordCount: 5,
            sport: FitSport.WeightTraining,
            avgHr: 120, maxHr: 145, minHr: 100,
            includeGps: false);

        var result = _sut.ParseActivityFile(UserId, stream, "weights.fit");

        result.ShouldNotBeNull();
        result!.RouteJson.ShouldBeNull();
        result.WorkoutType.ShouldBe(WorkoutType.WeightTraining);
    }

    [Test]
    public void ParseActivityFile_FitWithGps_RouteJsonIsPopulated()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 3, 6, 30, 0, TimeSpan.Zero),
            durationSeconds: 2700,
            recordCount: 20,
            sport: FitSport.Running,
            avgHr: 150, maxHr: 172, minHr: 125,
            includeGps: true);

        var result = _sut.ParseActivityFile(UserId, stream, "run.fit");

        result.ShouldNotBeNull();
        result!.RouteJson.ShouldNotBeNullOrEmpty();
        result.RouteJson!.ShouldContain("latitude");
        result.RouteJson.ShouldContain("longitude");
    }

    [Test]
    public void ParseActivityFile_FitExternalIdContainsTimestamp()
    {
        var start = new DateTimeOffset(2024, 6, 1, 8, 0, 0, TimeSpan.Zero);
        using var stream = MakeFitStream(start, 1800, 4, FitSport.Running, 145, 168, 115, false);

        var result = _sut.ParseActivityFile(UserId, stream, "run.fit");

        result.ShouldNotBeNull();
        result!.ExternalActivityId.ShouldStartWith("fit_");
        result.ExternalActivityId.ShouldContain("20240601");
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // File-type routing (ParseActivityFile dispatch)
    // ═══════════════════════════════════════════════════════════════════════════

    [Test]
    public void ParseActivityFile_UnknownExtension_ReturnsNull()
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes("not a real file"));
        _sut.ParseActivityFile(UserId, stream, "data.csv").ShouldBeNull();
    }

    [Test]
    public void ParseActivityFile_CorruptFit_ReturnsNull()
    {
        using var stream = new MemoryStream(new byte[] { 0x0E, 0x10, 0x78, 0x02, 0x00, 0x00, 0x00 });
        _sut.ParseActivityFile(UserId, stream, "corrupt.fit").ShouldBeNull();
    }

    [Test]
    public void ParseActivityFile_CorruptGpx_ReturnsNull()
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes("<broken xml <<"));
        _sut.ParseActivityFile(UserId, stream, "corrupt.gpx").ShouldBeNull();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // FIT — Garmin-specific field validation
    // ═══════════════════════════════════════════════════════════════════════════

    [Test]
    public void FitDecoder_GarminSwimming_MapsToSwimmingWorkoutType()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 5, 7, 0, 0, TimeSpan.Zero),
            durationSeconds: 2700,
            recordCount: 5,
            sport: FitSport.Swimming,
            avgHr: 135, maxHr: 155, minHr: 110,
            includeGps: false);

        var result = FitDecoder.Decode(UserId, stream);

        result.ShouldNotBeNull();
        result!.WorkoutType.ShouldBe(WorkoutType.Swimming);
    }

    [Test]
    public void FitDecoder_Time85pct_IsCalculatedFromHrRecords()
    {
        // With maxHr=180 → threshold=153; only records with hr≥153 count
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 1, 8, 0, 0, TimeSpan.Zero),
            durationSeconds: 3600,
            recordCount: 10,
            sport: FitSport.Running,
            avgHr: 155, maxHr: 180, minHr: 130,
            includeGps: false);

        var result = FitDecoder.Decode(UserId, stream);

        result.ShouldNotBeNull();
        result!.TimeAbove85PercentHRmaxMinutes.ShouldNotBeNull();
        result.TimeAbove85PercentHRmaxMinutes!.Value.ShouldBeGreaterThanOrEqualTo(0);
        result.TimeAbove85PercentHRmaxMinutes.Value.ShouldBeLessThanOrEqualTo(60);
    }

    [Test]
    public void FitDecoder_DistanceMeters_ComesFromSessionField()
    {
        using var stream = MakeFitStream(
            startUtc: new DateTimeOffset(2024, 6, 1, 8, 0, 0, TimeSpan.Zero),
            durationSeconds: 3600,
            recordCount: 4,
            sport: FitSport.Running,
            avgHr: 150, maxHr: 175, minHr: 125,
            includeGps: false,
            distanceMeters: 10_000);

        var result = FitDecoder.Decode(UserId, stream);

        result.ShouldNotBeNull();
        result!.DistanceMeters.ShouldBe(10_000.0);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // GPX / TCX stream builders
    // ═══════════════════════════════════════════════════════════════════════════

    /// <summary>Builds a minimal GPX 1.1 stream with N evenly-spaced track points.</summary>
    private static MemoryStream MakeGpxStream(
        string startIso, int durationSeconds, int pointCount, bool withHr)
    {
        var start = DateTimeOffset.Parse(startIso);
        double stepSec = pointCount > 1 ? durationSeconds / (double)(pointCount - 1) : 0;

        var sb = new StringBuilder();
        sb.AppendLine("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        sb.AppendLine("<gpx version=\"1.1\" xmlns=\"http://www.topografix.com/GPX/1/1\"" +
                      " xmlns:gpxtpx=\"http://www.garmin.com/xmlschemas/TrackPointExtension/v1\">");
        sb.AppendLine("<trk><trkseg>");

        for (int i = 0; i < pointCount; i++)
        {
            var t = start.AddSeconds(i * stepSec);
            var lat = 50.0 + i * 0.001;
            var lon = 30.0 + i * 0.001;
            sb.Append($"""<trkpt lat="{lat:F6}" lon="{lon:F6}">""");
            sb.Append($"<ele>{100 + i}</ele>");
            sb.Append($"<time>{t:yyyy-MM-ddTHH:mm:ssZ}</time>");
            if (withHr)
            {
                sb.Append("""<extensions><gpxtpx:TrackPointExtension>""");
                sb.Append($"<gpxtpx:hr>{150 + i}</gpxtpx:hr>");
                sb.Append("</gpxtpx:TrackPointExtension></extensions>");
            }
            sb.AppendLine("</trkpt>");
        }

        sb.AppendLine("</trkseg></trk></gpx>");
        return new MemoryStream(Encoding.UTF8.GetBytes(sb.ToString()));
    }

    /// <summary>Builds a minimal Garmin TCX stream.</summary>
    private static MemoryStream MakeTcxStream(
        string startIso, int durationSeconds, int pointCount, string sport, bool withHr)
    {
        var start = DateTimeOffset.Parse(startIso);
        double step = pointCount > 1 ? durationSeconds / (double)(pointCount - 1) : 0;
        var ns = "http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2";

        var sb = new StringBuilder();
        sb.AppendLine("""<?xml version="1.0" encoding="UTF-8"?>""");
        sb.AppendLine($"""<TrainingCenterDatabase xmlns="{ns}">""");
        sb.AppendLine($"<Activities><Activity Sport=\"{sport}\">");
        sb.AppendLine($"<Lap StartTime=\"{start:yyyy-MM-ddTHH:mm:ssZ}\"><Track>");

        for (int i = 0; i < pointCount; i++)
        {
            var t = start.AddSeconds(i * step);
            var lat = 50.0 + i * 0.001;
            var lon = 30.0 + i * 0.001;
            sb.AppendLine("<Trackpoint>");
            sb.AppendLine($"<Time>{t:yyyy-MM-ddTHH:mm:ssZ}</Time>");
            sb.AppendLine($"<Position><LatitudeDegrees>{lat:F6}</LatitudeDegrees><LongitudeDegrees>{lon:F6}</LongitudeDegrees></Position>");
            sb.AppendLine($"<AltitudeMeters>{100 + i}</AltitudeMeters>");
            if (withHr)
                sb.AppendLine($"<HeartRateBpm><Value>{145 + i}</Value></HeartRateBpm>");
            sb.AppendLine("</Trackpoint>");
        }

        sb.AppendLine("</Track></Lap></Activity></Activities></TrainingCenterDatabase>");
        return new MemoryStream(Encoding.UTF8.GetBytes(sb.ToString()));
    }


    private enum FitSport : byte
    {
        Running = 1, Cycling = 2, Swimming = 5,
        WeightTraining = 4, Hiking = 10, Rowing = 11,
    }

    /// <summary>
    /// Generates a minimal but valid FIT binary stream that the FitDecoder can fully parse.
    ///
    /// Structure:
    ///   File header (14 bytes)
    ///   Definition message for record (msg 20) — timestamp, lat, lon, heart_rate, distance
    ///   N data messages for record
    ///   Definition message for session (msg 18) — sport, start_time, elapsed, distance, avg/max/min hr
    ///   1 data message for session
    ///   File CRC placeholder (2 bytes, not validated by decoder)
    /// </summary>
    private static MemoryStream MakeFitStream(
        DateTimeOffset startUtc,
        int durationSeconds,
        int recordCount,
        FitSport sport,
        byte avgHr, byte maxHr, byte minHr,
        bool includeGps,
        double distanceMeters = 5000)
    {
        // FIT epoch
        var fitEpoch = new DateTimeOffset(1989, 12, 31, 0, 0, 0, TimeSpan.Zero);
        uint startFit = (uint)(startUtc - fitEpoch).TotalSeconds;

        using var data = new MemoryStream();
        using var w = new BinaryWriter(data);

        //  1. Definition message for record (local type 0, global 20) 
        // Header: definition, local type 0 → 0x40
        w.Write((byte)0x40);
        w.Write((byte)0x00);   // reserved
        w.Write((byte)0x00);   // architecture: little-endian
        w.Write((ushort)20);   // global message: record
        w.Write((byte)5);      // 5 fields

        // field: timestamp (253), uint32=4 bytes, base type 0x86
        w.Write((byte)253); w.Write((byte)4); w.Write((byte)0x86);
        // field: position_lat (0), sint32=4 bytes, base type 0x85
        w.Write((byte)0); w.Write((byte)4); w.Write((byte)0x85);
        // field: position_long (1), sint32=4 bytes, base type 0x85
        w.Write((byte)1); w.Write((byte)4); w.Write((byte)0x85);
        // field: heart_rate (3), uint8=1 byte, base type 0x02
        w.Write((byte)3); w.Write((byte)1); w.Write((byte)0x02);
        // field: distance (5), uint32=4 bytes, base type 0x86
        w.Write((byte)5); w.Write((byte)4); w.Write((byte)0x86);

        //  2. Record data messages 
        double stepSec = recordCount > 1 ? durationSeconds / (double)(recordCount - 1) : 0;
        double mPerRecord = distanceMeters / Math.Max(recordCount - 1, 1);

        const int InvalidSint32 = unchecked((int)0x7FFFFFFF);

        for (int i = 0; i < recordCount; i++)
        {
            uint ts = startFit + (uint)(i * stepSec);

            // lat/lon in semicircles (50.xxx° N, 30.xxx° E)
            int latSemi = includeGps
                ? (int)((50.0 + i * 0.001) / 180.0 * 2_147_483_648.0)
                : InvalidSint32;
            int lonSemi = includeGps
                ? (int)((30.0 + i * 0.001) / 180.0 * 2_147_483_648.0)
                : InvalidSint32;

            byte hr = (byte)Math.Clamp(minHr + (maxHr - minHr) * i / Math.Max(recordCount - 1, 1), minHr, maxHr);
            uint distCm = (uint)(i * mPerRecord * 100); // cm

            w.Write((byte)0x00);    // data message, local type 0
            w.Write(ts);
            w.Write(latSemi);
            w.Write(lonSemi);
            w.Write(hr);
            w.Write(distCm);
        }

        //  3. Definition message for session (local type 1, global 18) 
        w.Write((byte)0x41);   // definition, local type 1
        w.Write((byte)0x00);   // reserved
        w.Write((byte)0x00);   // little-endian
        w.Write((ushort)18);   // global message: session
        w.Write((byte)7);      // 7 fields

        // start_time (2), uint32
        w.Write((byte)2); w.Write((byte)4); w.Write((byte)0x86);
        // sport (7), enum=uint8
        w.Write((byte)7); w.Write((byte)1); w.Write((byte)0x00);
        // total_elapsed_time (9), uint32 (scale ×1000 = ms)
        w.Write((byte)9); w.Write((byte)4); w.Write((byte)0x86);
        // total_distance (14), uint32 (scale ×100 = cm)
        w.Write((byte)14); w.Write((byte)4); w.Write((byte)0x86);
        // avg_heart_rate (16), uint8
        w.Write((byte)16); w.Write((byte)1); w.Write((byte)0x02);
        // max_heart_rate (17), uint8
        w.Write((byte)17); w.Write((byte)1); w.Write((byte)0x02);
        // min_heart_rate (18), uint8
        w.Write((byte)18); w.Write((byte)1); w.Write((byte)0x02);

        //  4. Session data message 
        w.Write((byte)0x01);                          // data message, local type 1
        w.Write(startFit);                            // start_time
        w.Write((byte)sport);                         // sport
        w.Write((uint)(durationSeconds * 1000));      // total_elapsed_time (ms)
        w.Write((uint)(distanceMeters * 100));        // total_distance (cm)
        w.Write(avgHr);
        w.Write(maxHr);
        w.Write(minHr);

        //  5. File CRC placeholder 
        w.Write((ushort)0x0000);

        var dataBytes = data.ToArray();
        uint dataSize = (uint)dataBytes.Length - 2;  // exclude trailing CRC

        using var file = new MemoryStream();
        using var hw = new BinaryWriter(file);

        hw.Write((byte)14);            // header size
        hw.Write((byte)0x10);          // protocol version 1.0
        hw.Write((ushort)2132);        // profile version
        hw.Write(dataSize);            // data size (excludes header + trailing CRC)
        hw.Write((byte)'.');
        hw.Write((byte)'F');
        hw.Write((byte)'I');
        hw.Write((byte)'T');
        hw.Write((ushort)0x0000);      // header CRC (not validated)
        hw.Write(dataBytes);           // data records + trailing CRC

        return new MemoryStream(file.ToArray());
    }
}

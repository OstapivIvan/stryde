using Stryde.Application.Common.Models;
using Stryde.Domain.Enums;
using System.Text.Json;

namespace Stryde.Infrastructure.ExternalServices.GpxImport;

/// <summary>
/// Decodes binary Garmin FIT files (Flexible and Interoperable Data Transfer).
///
/// Spec: https://developer.garmin.com/fit/protocol/
///
/// Extracts from:
///   - Message 20 (record) — per-second: lat, lon, heart_rate, distance, timestamp
///   - Message 18 (session) — summary: sport, total_distance, avg_hr, max_hr, elapsed_time
///
/// Returns the same <see cref="NormalizedTrackerData"/> that GPX/TCX import produces,
/// so the rest of the pipeline doesn't need to know which format was used.
/// </summary>
public static class FitDecoder
{
    //  FIT epoch: seconds since 1989-12-31 00:00:00 UTC 
    private static readonly DateTimeOffset FitEpoch =
        new(1989, 12, 31, 0, 0, 0, TimeSpan.Zero);

    //  Semicircle → degrees 
    private const double SemiToDeg = 180.0 / 2_147_483_648.0; // 180 / 2^31

    //  Invalid sentinel values per base type 
    private const byte InvalidUint8 = 0xFF;
    private const ushort InvalidUint16 = 0xFFFF;
    private const uint InvalidUint32 = 0xFFFFFFFF;
    private const int InvalidSint32 = unchecked((int)0x7FFFFFFF);

    private const ushort MsgSession = 18;
    private const ushort MsgRecord = 20;

    private const byte FldTimestamp = 253;
    private const byte FldLatSemi = 0;
    private const byte FldLonSemi = 1;
    private const byte FldHeartRate = 3;
    private const byte FldDistanceCm = 5;

    private const byte FldSessionSport = 7;
    private const byte FldSessionElapsedMs = 9;
    private const byte FldSessionDistCm = 14;
    private const byte FldSessionAvgHr = 16;
    private const byte FldSessionMaxHr = 17;
    private const byte FldSessionMinHr = 18;
    private const byte FldSessionStartTime = 2;


    public static NormalizedTrackerData? Decode(
        string userId, Stream stream, WorkoutType hint = WorkoutType.Other)
    {
        try
        {
            return DoDecode(userId, stream, hint);
        }
        catch
        {
            return null;  // corrupted / unsupported FIT variant → caller logs
        }
    }


    private static NormalizedTrackerData? DoDecode(
        string userId, Stream stream, WorkoutType hint)
    {
        using var reader = new BinaryReader(stream, System.Text.Encoding.ASCII, leaveOpen: true);

        var headerSize = reader.ReadByte();           // 12 or 14
        reader.ReadByte();                            // protocol version
        reader.ReadUInt16();                          // profile version (LE)
        var dataSize = reader.ReadUInt32();           // data bytes (LE)
        var sig = reader.ReadBytes(4);                // must be ".FIT"

        if (sig[0] != '.' || sig[1] != 'F' || sig[2] != 'I' || sig[3] != 'T')
            return null;  // not a FIT file

        if (headerSize >= 14) reader.ReadUInt16();   // optional header CRC

        // local message type (0-15) → definition
        var definitions = new Dictionary<int, MessageDefinition>();

        var records = new List<RecordPoint>();
        SessionSummary? sessionSummary = null;
        uint lastTimestamp = 0;

        //  Read data records 
        long bytesRead = 0;
        while (bytesRead < dataSize)
        {
            var hdr = reader.ReadByte();
            bytesRead++;

            //  Compressed timestamp record (bit 7 = 1) 
            if ((hdr & 0x80) != 0)
            {
                var localType = (hdr >> 5) & 0x03;
                var timeOffset = (uint)(hdr & 0x1F);

                // Rollover-safe timestamp reconstruction
                lastTimestamp = (lastTimestamp & 0xFFFFFFE0u) | timeOffset;
                if (timeOffset < (lastTimestamp & 0x1F))
                    lastTimestamp += 0x20u;  // handle 32-second rollover

                if (definitions.TryGetValue(localType, out var compDef))
                {
                    var fieldData = ReadFields(reader, compDef);
                    bytesRead += compDef.DataSize;
                    if (compDef.GlobalMessageNum == MsgRecord)
                        records.Add(ParseRecord(fieldData, compDef, lastTimestamp));
                }
                continue;
            }

            bool isDefinition = (hdr & 0x40) != 0;
            bool hasDeveloper = (hdr & 0x20) != 0;
            int localMsgType = hdr & 0x0F;

            if (isDefinition)
            {
                //  Definition message 
                reader.ReadByte();                  // reserved
                var arch = reader.ReadByte();  // 0=LE, 1=BE
                var globalNum = ReadUInt16(reader, arch);
                var fieldCount = reader.ReadByte();
                bytesRead += 5;

                var fields = new FieldDef[fieldCount];
                for (int i = 0; i < fieldCount; i++)
                {
                    fields[i] = new FieldDef(
                        Num: reader.ReadByte(),
                        Size: reader.ReadByte(),
                        BaseType: reader.ReadByte());
                    bytesRead += 3;
                }

                // Skip developer fields if present
                if (hasDeveloper)
                {
                    var devCount = reader.ReadByte();
                    bytesRead++;
                    for (int i = 0; i < devCount; i++)
                    {
                        reader.ReadBytes(3);
                        bytesRead += 3;
                    }
                }

                int dataSize2 = fields.Sum(f => f.Size);
                definitions[localMsgType] = new MessageDefinition(globalNum, arch, fields, dataSize2);
            }
            else
            {
                if (!definitions.TryGetValue(localMsgType, out var def))
                {
                    return null;
                }

                var fieldData = ReadFields(reader, def);
                bytesRead += def.DataSize;

                switch (def.GlobalMessageNum)
                {
                    case MsgRecord:
                        {
                            var pt = ParseRecord(fieldData, def, lastTimestamp);
                            if (pt.Timestamp > 0) lastTimestamp = pt.Timestamp;
                            records.Add(pt);
                            break;
                        }
                    case MsgSession:
                        sessionSummary = ParseSession(fieldData, def);
                        break;
                }
            }
        }

        return BuildResult(userId, records, sessionSummary, hint);
    }


    private static Dictionary<byte, byte[]> ReadFields(BinaryReader reader, MessageDefinition def)
    {
        var result = new Dictionary<byte, byte[]>(def.Fields.Length);
        foreach (var f in def.Fields)
        {
            var bytes = reader.ReadBytes(f.Size);
            result[f.Num] = bytes;
        }
        return result;
    }


    private static RecordPoint ParseRecord(
        Dictionary<byte, byte[]> fields, MessageDefinition def, uint fallbackTimestamp)
    {
        bool isBigEndian = def.Architecture == 1;

        uint ts = ReadFieldUint32(fields, FldTimestamp, isBigEndian) is var t && t != InvalidUint32 ? t : fallbackTimestamp;
        int lat = ReadFieldSint32(fields, FldLatSemi, isBigEndian);
        int lon = ReadFieldSint32(fields, FldLonSemi, isBigEndian);
        byte hr = ReadFieldUint8(fields, FldHeartRate);
        uint dist = ReadFieldUint32(fields, FldDistanceCm, isBigEndian);

        double? latDeg = (lat != InvalidSint32) ? lat * SemiToDeg : null;
        double? lonDeg = (lon != InvalidSint32) ? lon * SemiToDeg : null;
        int? hrBpm = (hr != InvalidUint8) ? hr : null;
        double? distM = (dist != InvalidUint32) ? dist / 100.0 : null;

        return new RecordPoint(ts, latDeg, lonDeg, hrBpm, distM);
    }


    private static SessionSummary ParseSession(
        Dictionary<byte, byte[]> fields, MessageDefinition def)
    {
        bool be = def.Architecture == 1;

        byte sport = ReadFieldUint8(fields, FldSessionSport);
        uint startTime = ReadFieldUint32(fields, FldSessionStartTime, be);
        uint elapsedMs = ReadFieldUint32(fields, FldSessionElapsedMs, be);
        uint distCm = ReadFieldUint32(fields, FldSessionDistCm, be);
        byte avgHr = ReadFieldUint8(fields, FldSessionAvgHr);
        byte maxHr = ReadFieldUint8(fields, FldSessionMaxHr);
        byte minHr = ReadFieldUint8(fields, FldSessionMinHr);

        return new SessionSummary(
            Sport: sport != InvalidUint8 ? sport : (byte)0,
            StartTime: startTime != InvalidUint32 ? startTime : 0u,
            ElapsedSeconds: elapsedMs != InvalidUint32 ? elapsedMs / 1000.0 : 0,
            DistanceMeters: distCm != InvalidUint32 ? distCm / 100.0 : null,
            AvgHr: avgHr != InvalidUint8 ? avgHr : null,
            MaxHr: maxHr != InvalidUint8 ? maxHr : null,
            MinHr: minHr != InvalidUint8 ? minHr : null
        );
    }

    // Build NormalizedTrackerData 

    private static NormalizedTrackerData? BuildResult(
        string userId,
        List<RecordPoint> records,
        SessionSummary? session,
        WorkoutType hint)
    {
        // Must have at least a session summary OR some records with timestamps
        var validRecords = records.Where(r => r.Timestamp > 0).OrderBy(r => r.Timestamp).ToList();

        DateTimeOffset startTime, endTime;
        int durationMinutes;

        if (session != null && session.StartTime > 0 && session.ElapsedSeconds > 0)
        {
            startTime = FitEpoch.AddSeconds(session.StartTime);
            endTime = startTime.AddSeconds(session.ElapsedSeconds);
            durationMinutes = (int)Math.Max(1, Math.Round(session.ElapsedSeconds / 60.0));
        }
        else if (validRecords.Count >= 2)
        {
            startTime = FitEpoch.AddSeconds(validRecords.First().Timestamp);
            endTime = FitEpoch.AddSeconds(validRecords.Last().Timestamp);
            durationMinutes = (int)Math.Max(1, (endTime - startTime).TotalMinutes);
        }
        else
        {
            return null; // not enough data
        }

        // HR stats — prefer session summary, fall back to per-record stats
        double? avgHr = session?.AvgHr;
        double? maxHr = session?.MaxHr;
        double? minHr = session?.MinHr;

        var hrRecords = validRecords.Where(r => r.Hr.HasValue).Select(r => r.Hr!.Value).ToList();
        if (hrRecords.Count > 0)
        {
            avgHr ??= hrRecords.Average();
            maxHr ??= (double)hrRecords.Max();
            minHr ??= (double)hrRecords.Min();
        }

        // Time above 85% HRmax
        double? time85 = null;
        if (hrRecords.Count > 0 && maxHr.HasValue && maxHr > 0)
        {
            var threshold = maxHr.Value * 0.85;
            var aboveCount = hrRecords.Count(hr => hr >= threshold);
            var minPerSample = durationMinutes / (double)hrRecords.Count;
            time85 = aboveCount * minPerSample;
        }

        // Distance — prefer session summary field (most accurate)
        double? distanceM = session?.DistanceMeters;
        if (!distanceM.HasValue && validRecords.Count > 0)
        {
            // Use last record's cumulative distance field
            var lastDist = validRecords.LastOrDefault(r => r.DistanceM.HasValue)?.DistanceM;
            distanceM = lastDist;
        }

        // Route JSON (only records with GPS)
        var gpsPoints = validRecords
            .Where(r => r.Lat.HasValue && r.Lon.HasValue)
            .Select(r => new { latitude = Math.Round(r.Lat!.Value, 6), longitude = Math.Round(r.Lon!.Value, 6) })
            .ToArray();
        string? routeJson = gpsPoints.Length > 1 ? JsonSerializer.Serialize(gpsPoints) : null;

        // Sport → WorkoutType
        WorkoutType workoutType = hint != WorkoutType.Other
            ? hint
            : MapSport(session?.Sport ?? 0);

        var rawJson = JsonSerializer.Serialize(new
        {
            format = "fit",
            recordCount = validRecords.Count,
            gpsPointCount = gpsPoints.Length,
            distanceMeters = distanceM.HasValue ? Math.Round(distanceM.Value, 1) : (double?)null,
        });

        var externalId = $"fit_{userId}_{startTime:yyyyMMddHHmmss}";

        return new NormalizedTrackerData(
            ExternalActivityId: externalId,
            UserId: userId,
            Source: Domain.Enums.DataSource.Other,
            WorkoutType: workoutType,
            StartTime: startTime,
            EndTime: endTime,
            DurationMinutes: durationMinutes,
            AverageHeartRate: avgHr.HasValue ? Math.Round(avgHr.Value, 1) : null,
            PeakHeartRate: maxHr,
            MinHeartRate: minHr,
            TimeAbove85PercentHRmaxMinutes: time85.HasValue ? Math.Round(time85.Value, 1) : null,
            HeartRateZonesJson: null,
            RawDataJson: rawJson,
            RouteJson: routeJson,
            DistanceMeters: distanceM.HasValue ? Math.Round(distanceM.Value, 1) : null
        );
    }


    private static WorkoutType MapSport(byte sport) => sport switch
    {
        1 => WorkoutType.Running,
        2 => WorkoutType.Cycling,
        5 => WorkoutType.Swimming,
        4 => WorkoutType.WeightTraining,   // fitness_equipment
        10 => WorkoutType.Walking,          // hiking
        11 => WorkoutType.Rowing,
        15 => WorkoutType.HIIT,             // training
        _ => WorkoutType.Other,
    };


    private static ushort ReadUInt16(BinaryReader r, byte arch) =>
        arch == 1
            ? (ushort)((r.ReadByte() << 8) | r.ReadByte())
            : r.ReadUInt16();

    private static byte ReadFieldUint8(Dictionary<byte, byte[]> fields, byte num) =>
        fields.TryGetValue(num, out var b) && b.Length >= 1 ? b[0] : InvalidUint8;

    private static uint ReadFieldUint32(Dictionary<byte, byte[]> fields, byte num, bool bigEndian)
    {
        if (!fields.TryGetValue(num, out var b) || b.Length < 4) return InvalidUint32;
        return bigEndian
            ? (uint)((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3])
            : BitConverter.ToUInt32(b, 0);
    }

    private static int ReadFieldSint32(Dictionary<byte, byte[]> fields, byte num, bool bigEndian)
    {
        if (!fields.TryGetValue(num, out var b) || b.Length < 4) return InvalidSint32;
        return bigEndian
            ? (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]
            : BitConverter.ToInt32(b, 0);
    }


    private record RecordPoint(
        uint Timestamp,
        double? Lat,
        double? Lon,
        int? Hr,
        double? DistanceM);

    private record SessionSummary(
        byte Sport,
        uint StartTime,
        double ElapsedSeconds,
        double? DistanceMeters,
        double? AvgHr,
        double? MaxHr,
        double? MinHr);

    private record FieldDef(byte Num, byte Size, byte BaseType);

    private record MessageDefinition(
        ushort GlobalMessageNum,
        byte Architecture,
        FieldDef[] Fields,
        int DataSize);
}

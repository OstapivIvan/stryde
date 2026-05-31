-- ============================================================
-- Demo athlete: stryde@example.test
-- Password: Administrator1!
-- 56 sessions: 2026-01-05 → 2026-05-09 (Long Run)
-- ============================================================

DO $$
DECLARE
  v_user_id TEXT := 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
  v_profile_id INT;
  s_ids INT[];
  s INT;
BEGIN

-- 1. AspNetUsers 
INSERT INTO "AspNetUsers" (
  "Id","UserName","NormalizedUserName","Email","NormalizedEmail",
  "EmailConfirmed","PasswordHash","SecurityStamp","ConcurrencyStamp",
  "PhoneNumberConfirmed","TwoFactorEnabled","LockoutEnabled","AccessFailedCount"
) VALUES (
  v_user_id,
  'stryde@example.test','STRYDE@EXAMPLE.TEST',
  'stryde@example.test','STRYDE@EXAMPLE.TEST',
  true,
  'AQAAAAEAAYagAAAAEF3hqOpT5xhfDgt1D9w0eTLItLGvpG4iehpvGohp32DpS3vrJNQ9jwvLhze2ctcFOg==',
  'STATIC_SECURITY_STAMP_DEMO','STATIC_CONCURRENCY_STAMP_DEMO',
  false,false,false,0
) ON CONFLICT ("Id") DO NOTHING;

--  2. UserProfile 
INSERT INTO "UserProfiles" (
  "UserId","RestingHeartRate","MaxHeartRate","WeightKg","HeightCm","DateOfBirth",
  "Created","CreatedBy","LastModified","LastModifiedBy"
) VALUES (
  v_user_id, 52, 188, 74.2, 178, '1997-08-15',
  NOW(), v_user_id, NOW(), v_user_id
) ON CONFLICT DO NOTHING
RETURNING "Id" INTO v_profile_id;

--  3. WorkoutSessions 
-- Using temp table to capture inserted IDs for metrics
CREATE TEMP TABLE IF NOT EXISTS _demo_sessions (seq INT, session_id INT);
TRUNCATE _demo_sessions;

WITH ins AS (
  INSERT INTO "WorkoutSessions" (
    "UserId","WorkoutType","Status","SessionName",
    "StartTime","EndTime","DurationMinutes","Rpe","SRpe","SRpeTracker",
    "Notes","DistanceMeters","AthleteReportedRpe","RpeReportedAt","RpeReportingPending",
    "Created","CreatedBy","LastModified","LastModifiedBy"
  ) VALUES
    (v_user_id,0,2,NULL,'2026-01-05 07:00:00+00','2026-01-05 07:45:00+00',45,5,225,337.5,'Training session 1',NULL,4,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-01-08 06:30:00+00','2026-01-08 07:30:00+00',60,7,420,660.5,'Training session 2',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-01-10 09:00:00+00','2026-01-10 09:50:00+00',50,8,400,679.1,'Training session 3',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-01-13 07:00:00+00','2026-01-13 08:15:00+00',75,6,450,624.4,'Training session 4',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-01-15 18:00:00+00','2026-01-15 18:30:00+00',30,9,270,470,'Training session 5',NULL,9,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-01-18 07:30:00+00','2026-01-18 08:30:00+00',60,6,360,510.7,'Training session 6',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-01-20 06:00:00+00','2026-01-20 06:50:00+00',50,7,350,591,'Training session 7',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-01-22 17:00:00+00','2026-01-22 17:55:00+00',55,8,440,746.4,'Training session 8',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-01-25 07:00:00+00','2026-01-25 08:30:00+00',90,6,540,761,'Training session 9',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-01-27 18:30:00+00','2026-01-27 18:55:00+00',25,10,250,NULL,'Training session 10',NULL,10,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-01-29 07:00:00+00','2026-01-29 08:15:00+00',75,5,375,612.1,'Training session 11',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-01 07:00:00+00','2026-02-01 07:55:00+00',55,7,385,560.4,'Training session 12',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-02-03 17:30:00+00','2026-02-03 18:30:00+00',60,9,540,NULL,'Training session 13',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-05 07:00:00+00','2026-02-05 07:40:00+00',40,4,160,302.9,'Training session 14',NULL,3,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-08 07:00:00+00','2026-02-08 08:05:00+00',65,8,520,857.2,'Training session 15',NULL,9,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-02-10 18:00:00+00','2026-02-10 18:35:00+00',35,9,315,563,'Training session 16',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-02-12 07:30:00+00','2026-02-12 08:50:00+00',80,6,480,737.6,'Training session 17',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-15 07:00:00+00','2026-02-15 07:50:00+00',50,6,300,422.8,'Training session 18',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-02-17 17:00:00+00','2026-02-17 17:45:00+00',45,8,360,601,'Training session 19',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-19 07:00:00+00','2026-02-19 08:10:00+00',70,7,490,822.1,'Training session 20',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-02-22 07:00:00+00','2026-02-22 08:00:00+00',60,5,300,454.4,'Training session 21',NULL,4,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-02-24 18:00:00+00','2026-02-24 18:30:00+00',30,10,300,503,'Training session 22',NULL,9,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-02-26 07:00:00+00','2026-02-26 08:25:00+00',85,6,510,706.6,'Training session 23',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-01 07:30:00+00','2026-03-01 08:15:00+00',45,7,315,485.7,'Training session 24',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-03-03 17:00:00+00','2026-03-03 17:55:00+00',55,8,440,764,'Training session 25',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-05 07:00:00+00','2026-03-05 07:50:00+00',50,5,250,386,'Training session 26',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-08 07:00:00+00','2026-03-08 08:15:00+00',75,7,525,817.1,'Training session 27',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-03-10 18:30:00+00','2026-03-10 18:55:00+00',25,9,225,NULL,'Training session 28',NULL,9,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-03-12 07:00:00+00','2026-03-12 08:10:00+00',70,6,420,573.1,'Training session 29',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-15 07:00:00+00','2026-03-15 07:55:00+00',55,8,440,719,'Training session 30',NULL,9,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-03-17 17:00:00+00','2026-03-17 17:50:00+00',50,7,350,522.8,'Training session 31',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-19 07:00:00+00','2026-03-19 07:40:00+00',40,4,160,305.9,'Training session 32',NULL,3,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-22 07:00:00+00','2026-03-22 08:30:00+00',90,6,540,803.4,'Training session 33',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-03-24 18:00:00+00','2026-03-24 18:30:00+00',30,10,300,NULL,'Training session 34',NULL,10,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-03-26 07:30:00+00','2026-03-26 08:35:00+00',65,5,325,511.4,'Training session 35',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-03-29 07:00:00+00','2026-03-29 08:00:00+00',60,7,420,676.3,'Training session 36',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-03-31 17:30:00+00','2026-03-31 18:25:00+00',55,8,440,750.4,'Training session 37',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-02 07:00:00+00','2026-04-02 07:45:00+00',45,6,270,407.8,'Training session 38',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-05 07:00:00+00','2026-04-05 08:10:00+00',70,7,490,764.3,'Training session 39',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-04-07 18:00:00+00','2026-04-07 18:30:00+00',30,9,270,NULL,'Training session 40',NULL,10,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-04-09 07:30:00+00','2026-04-09 08:45:00+00',75,5,375,551.5,'Training session 41',NULL,4,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-12 07:00:00+00','2026-04-12 07:50:00+00',50,7,350,529.3,'Training session 42',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-04-14 17:00:00+00','2026-04-14 18:00:00+00',60,8,480,831.6,'Training session 43',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-16 07:00:00+00','2026-04-16 08:00:00+00',60,6,360,502.9,'Training session 44',NULL,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-19 07:00:00+00','2026-04-19 08:20:00+00',80,7,560,871.6,'Training session 45',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,NULL,'2026-04-21 18:30:00+00','2026-04-21 18:55:00+00',25,10,250,NULL,'Training session 46',NULL,10,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,NULL,'2026-04-23 07:00:00+00','2026-04-23 08:00:00+00',60,5,300,502.9,'Training session 47',NULL,4,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-26 07:00:00+00','2026-04-26 07:55:00+00',55,8,440,728.4,'Training session 48',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,NULL,'2026-04-28 17:00:00+00','2026-04-28 17:50:00+00',50,7,350,552.6,'Training session 49',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,NULL,'2026-04-30 07:00:00+00','2026-04-30 07:45:00+00',45,5,225,364,'Training session 50',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,'Morning Easy Run','2026-05-01 07:30:00+00','2026-05-01 08:20:00+00',50,6,300,452.9,'Felt comfortable throughout. Kept HR in Z3.',8800,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,1,2,'Endurance Ride','2026-05-03 09:00:00+00','2026-05-03 10:05:00+00',65,6,390,611.8,'Steady aerobic effort. Good cadence.',NULL,5,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,3,2,'Upper Body Strength','2026-05-04 08:00:00+00','2026-05-04 08:55:00+00',55,7,385,553.4,'Push/pull split. PRd on bench press.',NULL,7,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,'Recovery Jog','2026-05-06 07:00:00+00','2026-05-06 07:40:00+00',40,5,200,297.1,'Very easy, legs still tired from weights.',7000,4,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,4,2,'Track Intervals','2026-05-07 17:30:00+00','2026-05-07 18:00:00+00',30,8,240,406,'6x400m with 90s rest. Hit all splits.',NULL,8,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id),
    (v_user_id,0,2,'Long Run','2026-05-09 08:00:00+00','2026-05-09 09:20:00+00',80,6,480,729.7,'Longest run of the block. Nutrition strategy worked well.',14500,6,'2026-05-18 18:49:50+00',false,NOW(),v_user_id,NOW(),v_user_id)
  RETURNING "Id", "StartTime"
)
INSERT INTO _demo_sessions (seq, session_id)
SELECT ROW_NUMBER() OVER (ORDER BY "StartTime") AS seq, "Id"
FROM ins;

--  4. TrainingLoadMetrics 
-- seq 1-50 map to sessions with HR data (all except sessions 10,28,34,40,46 which have NULL SRpeTracker for HIIT with no HR)
-- Using array lookup via temp table
INSERT INTO "TrainingLoadMetrics" (
  "UserId","WorkoutSessionId","SRpe","RpeEstimate","IntensityFactor","SRpeTracker",
  "AcuteTrainingLoad","ChronicTrainingLoad","TrainingStressBalance",
  "HrZonesJson","RelativeEffort","EdwardsTrImp","LucyTrImp","PersonalSrpe",
  "CalculatedAt","Created","CreatedBy","LastModified","LastModifiedBy"
)
SELECT
  v_user_id,
  ds.session_id,
  m.srpe, m.rpe_est, m.if_val, m.srpe_tracker,
  m.atl, m.ctl, m.tsb,
  m.hr_zones, m.rel_effort, m.edwards, m.lucy, NULL,
  NOW(), NOW(), v_user_id, NOW(), v_user_id
FROM _demo_sessions ds
JOIN (VALUES
  (1, 225,7.5,1,337.5,5.4,1.3,-4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":45,"Zone4Minutes":0,"Zone5Minutes":0}',137,135,142.4),
  (2, 420,9.56,1.152,660.5,15.4,3.8,-11.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":50.9,"Zone4Minutes":5.9,"Zone5Minutes":3.2}',211,192.3,359.4),
  (3, 400,9.63,1.41,679.1,24.9,6.2,-18.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":29.5,"Zone4Minutes":13.3,"Zone5Minutes":7.2}',191,177.7,306.1),
  (4, 450,8.09,1.029,624.4,30.2,8.9,-21.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":72.8,"Zone4Minutes":1.6,"Zone5Minutes":0.6}',253,227.8,286.6),
  (5, 270,10,1.567,470,26.7,10.5,-16.2,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":13,"Zone4Minutes":11,"Zone5Minutes":5.9}',120,112.5,204.6),
  (6, 360,8.46,1.007,510.7,25.7,12.6,-13.1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":59.6,"Zone4Minutes":0.3,"Zone5Minutes":0.1}',201,180.5,257.3),
  (7, 350,10,1.182,591,23.3,14.7,-8.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":40.9,"Zone4Minutes":5.9,"Zone5Minutes":3.2}',178,162.3,341),
  (8, 440,9.71,1.398,746.4,27.4,17.4,-10,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":33.1,"Zone4Minutes":14.2,"Zone5Minutes":7.7}',209,194.6,344.1),
  (9, 540,8.46,1,761,31.7,20.6,-11.1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":90,"Zone4Minutes":0,"Zone5Minutes":0}',370,270,385.9),
  (11, 375,8.16,1,612.1,27.7,24.3,-3.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":75,"Zone4Minutes":0,"Zone5Minutes":0}',282,225,293.4),
  (12, 385,8.53,1.195,560.4,24,26.6,2.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":44.3,"Zone4Minutes":7,"Zone5Minutes":3.7}',196,179.4,241.3),
  (14, 160,7.57,1,302.9,25.8,26.9,1.1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":40,"Zone4Minutes":0,"Zone5Minutes":0}',124,120,129.7),
  (15, 520,9.85,1.338,857.2,29,27.6,-1.4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":43,"Zone4Minutes":14.3,"Zone5Minutes":7.7}',243,224.7,424.7),
  (16, 315,10,1.609,563,23.7,26.8,3.1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":13.7,"Zone4Minutes":13.8,"Zone5Minutes":7.5}',142,133.8,238.7),
  (17, 480,9.12,1.011,737.6,31.3,28.1,-3.2,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":79.1,"Zone4Minutes":0.6,"Zone5Minutes":0.3}',268,241.2,420),
  (18, 300,8.46,1,422.8,26.1,27.7,1.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":50,"Zone4Minutes":0,"Zone5Minutes":0}',206,150,214.4),
  (19, 360,10,1.336,601,27.1,27.8,0.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":29.9,"Zone4Minutes":9.8,"Zone5Minutes":5.3}',168,155.4,306.9),
  (20, 490,9.71,1.21,822.1,27.4,28.1,0.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":55.3,"Zone4Minutes":9.6,"Zone5Minutes":5.1}',251,229.8,438),
  (21, 300,7.57,1,454.4,27.4,26.6,-0.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":60,"Zone4Minutes":0,"Zone5Minutes":0}',187,180,194.5),
  (23, 510,8.24,1.009,706.6,26.4,27.7,1.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":84.2,"Zone4Minutes":0.5,"Zone5Minutes":0.3}',284,256.1,340.2),
  (24, 315,9.04,1.193,485.7,26.8,27.3,0.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":36.3,"Zone4Minutes":5.7,"Zone5Minutes":3}',160,146.7,231.1),
  (25, 440,10,1.389,764,30.1,26.7,-3.4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":33.6,"Zone4Minutes":13.9,"Zone5Minutes":7.5}',209,193.9,375.2),
  (26, 250,7.72,1,386,23.9,27.3,3.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":50,"Zone4Minutes":0,"Zone5Minutes":0}',163,150,170),
  (27, 525,9.34,1.167,817.1,28.9,27.3,-1.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":62.5,"Zone4Minutes":8.1,"Zone5Minutes":4.4}',265,241.9,420.7),
  (29, 420,8.01,1.021,573.1,27.9,26.4,-1.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":68.5,"Zone4Minutes":1.1,"Zone5Minutes":0.4}',235,211.9,261.4),
  (30, 440,9.34,1.4,719,25.8,27.2,1.4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":33,"Zone4Minutes":14.3,"Zone5Minutes":7.7}',209,194.7,308.5),
  (31, 350,9.04,1.156,522.8,28.8,27.2,-1.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":42.2,"Zone4Minutes":5.1,"Zone5Minutes":2.7}',176,160.5,256.7),
  (32, 160,7.65,1,305.9,22.6,25.2,2.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":40,"Zone4Minutes":0,"Zone5Minutes":0}',127,120,132.8),
  (33, 540,8.68,1.029,803.4,25,26.6,1.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":87.4,"Zone4Minutes":1.8,"Zone5Minutes":0.8}',303,273.4,413.1),
  (35, 325,7.87,1,511.4,27.7,25.5,-2.2,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":65,"Zone4Minutes":0,"Zone5Minutes":0}',222,195,231.6),
  (36, 420,9.26,1.217,676.3,24.9,26.2,1.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":47,"Zone4Minutes":8.4,"Zone5Minutes":4.6}',215,197.6,329.2),
  (37, 440,9.93,1.375,750.4,28.2,26.2,-2.1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":34.4,"Zone4Minutes":13.4,"Zone5Minutes":7.2}',208,192.8,367.2),
  (38, 270,8.75,1.036,407.8,26.9,26.3,-0.6,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":43.4,"Zone4Minutes":1,"Zone5Minutes":0.6}',152,137.2,211.3),
  (39, 490,8.97,1.217,764.3,28.6,26.1,-2.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":54.8,"Zone4Minutes":9.9,"Zone5Minutes":5.3}',251,230.5,351.5),
  (41, 375,7.35,1,551.5,27,26.1,-1,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":75,"Zone4Minutes":0,"Zone5Minutes":0}',217,225,226.3),
  (42, 350,8.97,1.18,529.3,23.7,25.5,1.8,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":41,"Zone4Minutes":5.8,"Zone5Minutes":3.2}',177,162.2,251.1),
  (43, 480,9.85,1.407,831.6,28.7,26.3,-2.4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":35.6,"Zone4Minutes":15.9,"Zone5Minutes":8.5}',229,212.9,392),
  (44, 360,8.38,1,502.9,28.3,27.5,-0.8,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":60,"Zone4Minutes":0,"Zone5Minutes":0}',241,180,251.5),
  (45, 560,9.12,1.195,871.6,33.3,27.6,-5.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":64.4,"Zone4Minutes":10.1,"Zone5Minutes":5.5}',285,261.1,420),
  (47, 300,8.38,1,502.9,26.4,27.2,0.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":60,"Zone4Minutes":0,"Zone5Minutes":0}',241,180,251.5),
  (48, 440,9.56,1.385,728.4,23.6,27.3,3.7,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":33.8,"Zone4Minutes":13.8,"Zone5Minutes":7.4}',208,193.6,329.5),
  (49, 350,9.04,1.222,552.6,26,26.8,0.8,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":38.9,"Zone4Minutes":7.2,"Zone5Minutes":3.9}',180,165,256.7),
  (50, 225,8.09,1,364,24.2,26.5,2.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":45,"Zone4Minutes":0,"Zone5Minutes":0}',165,135,172),
  (51, 300,8.68,1.044,452.9,7.1,1.8,-5.4,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":47.8,"Zone4Minutes":1.6,"Zone5Minutes":0.6}',169,152.8,229.5),
  (52, 390,9.41,1,611.8,16.4,4.1,-12.3,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":65,"Zone4Minutes":0,"Zone5Minutes":0}',358,195,372.7),
  (53, 385,8.9,1.131,553.4,25.6,6.4,-19.2,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":47.8,"Zone4Minutes":4.7,"Zone5Minutes":2.5}',192,174.7,270.1),
  (54, 200,7.43,1,297.1,30.4,7.6,-22.8,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":40,"Zone4Minutes":0,"Zone5Minutes":0}',119,120,123.6),
  (55, 240,10,1.353,406,28.9,9,-19.9,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":19.4,"Zone4Minutes":6.9,"Zone5Minutes":3.7}',113,104.3,204.6),
  (56, 480,8.82,1.034,729.7,40.4,11.9,-28.5,'{"Zone1Minutes":0,"Zone2Minutes":0,"Zone3Minutes":77.3,"Zone4Minutes":1.8,"Zone5Minutes":0.9}',270,243.6,384.1)
) AS m(seq, srpe, rpe_est, if_val, srpe_tracker, atl, ctl, tsb, hr_zones, rel_effort, edwards, lucy)
ON ds.seq = m.seq;

RAISE NOTICE 'Demo athlete stryde@example.test seeded successfully (% sessions)', (SELECT COUNT(*) FROM _demo_sessions);

END $$;

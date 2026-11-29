-- Choose the stack's AnalyticsDatabase and AnalyticsWorkgroup in Athena.
-- Always restrict the projected dt partition to keep scans small.
-- Replace dates with dates containing your test events.
SELECT event_type, count(*) AS events, count(DISTINCT actor_id) AS active_users
FROM raw_events
WHERE dt BETWEEN '2026-11-29' AND '2026-12-05'
GROUP BY event_type ORDER BY events DESC;

SELECT properties.scale AS scale, properties.notation AS input_system,
       count(*) AS save_events
FROM raw_events
WHERE dt BETWEEN '2026-11-29' AND '2026-12-05'
  AND event_type = 'composition_saved'
GROUP BY 1, 2 ORDER BY save_events DESC;

-- At-least-once transport check: should produce no rows.
SELECT event_id, count(*) AS copies
FROM raw_events WHERE dt = '2026-11-29'
GROUP BY event_id HAVING count(*) > 1;

-- Daily activity is pseudonymous, not anonymous. actor_id remains linkable.
SELECT dt, count(DISTINCT actor_id) AS active_users
FROM raw_events
WHERE dt BETWEEN '2026-11-29' AND '2026-12-05'
GROUP BY dt ORDER BY dt;

-- Learning exercise: replace the destination with YOUR LakeBucket output.
-- Run once against an empty curated prefix; CTAS cannot overwrite an existing one.
-- Keep dt last because it is the partition column. Change dates first.
CREATE TABLE curated_events
WITH (
  format = 'PARQUET', write_compression = 'SNAPPY',
  external_location = 's3://REPLACE_WITH_YOUR_LAKE_BUCKET/curated/events/v1/',
  partitioned_by = ARRAY['dt']
) AS
SELECT schema_version, event_id, event_type, actor_id, occurred_at,
       received_at, properties, dt
FROM (
  SELECT *, row_number() OVER (PARTITION BY event_id ORDER BY received_at) AS rn
  FROM raw_events WHERE dt BETWEEN '2026-11-29' AND '2026-12-05'
) WHERE rn = 1;

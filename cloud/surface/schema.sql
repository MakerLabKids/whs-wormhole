-- Wormhole Surface: D1 schema. Idempotent; run with
--   npx wrangler d1 execute wormhole --remote --file schema.sql
-- Timestamps are unix seconds (INTEGER). JSON columns are TEXT.

-- One row per Burrow: its latest snapshot (bins + status), upserted every 60 s.
CREATE TABLE IF NOT EXISTS edges (
  edge_id    TEXT PRIMARY KEY,
  room       INTEGER,
  ts         INTEGER,          -- the Burrow's clock at snapshot time
  clk        TEXT,             -- ntp | peer | free
  snapshot   TEXT,             -- JSON {uid: entry}
  status     TEXT,             -- JSON status block
  roster_at  INTEGER,          -- last time this edge sent a roster
  updated_at INTEGER           -- Worker clock when the row was written
);

-- Roster: what we know about each Bin (upsert on change only).
CREATE TABLE IF NOT EXISTS bins (
  uid        TEXT PRIMARY KEY,
  name       TEXT,
  team       TEXT,
  period     INTEGER,
  bin        INTEGER,
  room       INTEGER,
  first_seen INTEGER,
  last_seen  INTEGER
);

-- Immutable casting blocks mirrored to R2; verified_at is set only after a read-back hash match.
CREATE TABLE IF NOT EXISTS castings (
  id          TEXT PRIMARY KEY,
  room        INTEGER,
  edge        TEXT,             -- edge named in the meta (sealer)
  origin      TEXT,             -- origin edge if the meta carries one
  t0          INTEGER,
  t1          INTEGER,
  rows        INTEGER,
  sha256      TEXT,
  size        INTEGER,
  r2_key      TEXT,
  received_at INTEGER,
  uploaded_by TEXT,             -- the Burrow whose token did the PUT
  rollups_at  INTEGER,
  verified_at INTEGER
);
CREATE INDEX IF NOT EXISTS castings_room_t0 ON castings (room, t0);

-- Per-Bin aggregates: data = JSON {metric: [min, avg, max, n]}.
CREATE TABLE IF NOT EXISTS rollups (
  uid  TEXT NOT NULL,
  step TEXT NOT NULL,           -- 5m | 1h
  ts   INTEGER NOT NULL,        -- bucket start
  data TEXT,
  PRIMARY KEY (uid, step, ts)
);
CREATE INDEX IF NOT EXISTS rollups_step_ts ON rollups (step, ts);

-- Logins: team accounts (shared passphrase) plus teacher/admin accounts.
CREATE TABLE IF NOT EXISTS teams (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT UNIQUE NOT NULL,
  period     INTEGER,
  bin        INTEGER,
  room       INTEGER,
  role       TEXT NOT NULL DEFAULT 'team' CHECK (role IN ('team', 'teacher', 'admin')),
  pass_hash  TEXT,              -- hex PBKDF2-SHA256, 100000 iterations, 32 bytes
  pass_salt  TEXT,              -- hex, 16 bytes
  created_at INTEGER,
  disabled   INTEGER NOT NULL DEFAULT 0
);

-- Cookie sessions, keyed by sha256(sessionId) so a D1 leak does not leak cookies.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  team_id    INTEGER NOT NULL,
  first_name TEXT,
  created_at INTEGER,
  last_seen  INTEGER,
  ua         TEXT
);
CREATE INDEX IF NOT EXISTS sessions_last_seen ON sessions (last_seen);

-- One row per HTML page load by a logged-in viewer (API polls do not count).
CREATE TABLE IF NOT EXISTS visits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ts         INTEGER,
  team_id    INTEGER,
  first_name TEXT,
  path       TEXT,
  ip_hash    TEXT
);
CREATE INDEX IF NOT EXISTS visits_ts ON visits (ts);
CREATE INDEX IF NOT EXISTS visits_team ON visits (team_id);

-- Login rate limiting: attempts per hashed IP per 10-minute window.
CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash      TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  n            INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, window_start)
);

-- Events: what a Burrow reports the moment it happens (bin quiet/back, Opal rebooted,
-- cloud back after an outage, service start). level: info | warn | alert.
CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER,          -- the Burrow's clock when it happened
  edge        TEXT,
  kind        TEXT,
  level       TEXT,
  text        TEXT,
  data        TEXT,             -- JSON, optional
  received_at INTEGER           -- Worker clock
);
CREATE INDEX IF NOT EXISTS events_received ON events (received_at);
CREATE INDEX IF NOT EXISTS events_edge_ts ON events (edge, ts);
-- the wall's 24-hour drop numbers (bin.quiet / bin.back) without reading the other kinds. Only
-- those rows are in it: building it writes a few rows, and a board's log line pays nothing for it.
-- (The query must spell the condition as here.)
CREATE INDEX IF NOT EXISTS events_drops ON events (received_at) WHERE kind IN ('bin.quiet', 'bin.back');
-- everything but the boards' log lines, newest first, without walking past the log lines
CREATE INDEX IF NOT EXISTS events_notlog ON events (received_at) WHERE kind != 'bin.log';

-- Alerts: one row per condition the Surface itself watches (a silent Burrow) or an
-- alert-level event it relayed; closed_at is set when the condition clears.
CREATE TABLE IF NOT EXISTS alerts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  key           TEXT NOT NULL,  -- edge:burrow1 | event:burrow1:opal ...
  edge          TEXT,
  text          TEXT,
  opened_at     INTEGER,
  closed_at     INTEGER,
  last_notified INTEGER,
  notify_error  TEXT
);
CREATE INDEX IF NOT EXISTS alerts_key_open ON alerts (key, closed_at);
CREATE INDEX IF NOT EXISTS alerts_closed ON alerts (closed_at);   -- the open ones, and the last 50 closed

-- Messages for a Bin's screen, set on the website: one row per (bin, slot), seq bumped on every
-- change. Listed to every Burrow (snapshot reply) until the Bin acks the seq in its push data
-- (msg_seq), which the next snapshot brings back; result is 'ok' or 'refused' (wrong PIN).
CREATE TABLE IF NOT EXISTS messages (
  uid          TEXT NOT NULL,
  slot         INTEGER NOT NULL,   -- 1-3 the team's, 4-5 the teacher's
  seq          INTEGER NOT NULL,
  title        TEXT,
  lines        TEXT,               -- JSON array of strings
  start_ts     INTEGER,
  end_ts       INTEGER,
  count        INTEGER NOT NULL DEFAULT 0,
  boot         INTEGER NOT NULL DEFAULT 0,
  cleared      INTEGER NOT NULL DEFAULT 0,
  pin          TEXT,
  set_by       TEXT,
  set_at       INTEGER,
  delivered_at INTEGER,
  result       TEXT,
  PRIMARY KEY (uid, slot)
);
-- every snapshot reply asks for the undelivered ones: read those, not the table
CREATE INDEX IF NOT EXISTS messages_pending ON messages (set_at) WHERE delivered_at IS NULL;

-- What each Bin says is on its screen (its message slots), as the Burrows relay it; rev is the
-- Bin's own revision counter. The website shows this as the current state and refuses a save
-- based on an older rev.
CREATE TABLE IF NOT EXISTS bin_messages (
  uid     TEXT PRIMARY KEY,
  rev     INTEGER,
  slots   TEXT,               -- JSON array
  edge    TEXT,
  seen_at INTEGER
);

-- Rollouts: the admin asks ONE Burrow at a time to move to a commit. The Surface fetches that
-- commit's tarball from GitHub once to learn its sha256; the Burrow's snapshot reply carries
-- {build, sha256, url} while the request is open; the Burrow downloads, verifies, installs,
-- restarts and reports its build; the row closes when the reported build matches.
CREATE TABLE IF NOT EXISTS rollouts (
  edge         TEXT PRIMARY KEY,
  build        TEXT NOT NULL,     -- the commit (short or full sha)
  sha256       TEXT NOT NULL,     -- of the tarball
  url          TEXT NOT NULL,
  requested_by TEXT,
  requested_at INTEGER,
  done_at      INTEGER,
  error        TEXT
);

-- Enrolled Burrows: a fresh Pi (a cloned card, "needs identity") calls POST /v1/enrol with the
-- fleet secret (ENROL_SECRET), its hardware serial and the room its Opal's subnet says it is in;
-- it gets the name burrow<room>, a fresh upload token (only its sha256 is kept here) and the
-- room's tunnel token (TUNNEL_TOKENS secret). A new Pi in a room replaces the old one: the old
-- token stops working. EDGE_TOKENS (the original static tokens) still work alongside.
CREATE TABLE IF NOT EXISTS enrolled (
  edge        TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL,
  serial      TEXT NOT NULL,
  room        INTEGER,
  eth_mac     TEXT,
  wlan_mac    TEXT,
  ip          TEXT,
  enrolled_at INTEGER,
  replaced    TEXT              -- the serial this Pi replaced, if any
);
CREATE INDEX IF NOT EXISTS enrolled_token ON enrolled (token_hash);   -- looked up on every request of an enrolled Burrow

-- Shows for a Bin's screen, sent from the website (lib/pbmshow.py plays them): show_files holds
-- each PBM (base64, small: <= 128x64, <= 100 frames); show_lists the bin's playlist and a revision
-- that bumps on every change. A Burrow's snapshot reply lists the bins whose board has not
-- reported the newest rev; the Burrow fetches the files by sha256 (GET /v1/edge/shows/<sha>) and
-- hands them to the Bin, which reports shows_rev in its data once it has them.
CREATE TABLE IF NOT EXISTS show_files (
  uid     TEXT NOT NULL,
  name    TEXT NOT NULL,          -- [a-z0-9-], the file is shows/<name>.pbm on the board
  sha256  TEXT NOT NULL,
  size    INTEGER,
  frames  INTEGER,
  w       INTEGER,
  h       INTEGER,
  data    TEXT,                   -- base64 of the PBM
  set_by  TEXT,
  set_at  INTEGER,
  PRIMARY KEY (uid, name)
);
CREATE INDEX IF NOT EXISTS show_files_sha ON show_files (sha256);
CREATE TABLE IF NOT EXISTS show_lists (
  uid       TEXT PRIMARY KEY,
  rev       INTEGER NOT NULL,     -- bumps on every upload, delete or playlist change
  list      TEXT,                 -- JSON array of show names in order, NULL = the board's default
  set_by    TEXT,
  set_at    INTEGER,
  board_rev INTEGER,              -- what the board last reported having
  board_at  INTEGER
);
-- every snapshot reply asks which boards are behind: read those, not the table
CREATE INDEX IF NOT EXISTS show_lists_pending ON show_lists (set_at) WHERE board_rev IS NULL OR board_rev != rev;

-- Pico code over Wi-Fi (lib/ota.py on the Bins): a release is one commit's worm-bin code files
-- (code paths only, never boot.py or data); targets say which bins should run which release
-- ("*" = every bin); a Burrow's snapshot reply lists the bins it hears that run something else.
CREATE TABLE IF NOT EXISTS pico_releases (
  version    TEXT PRIMARY KEY,     -- the commit, 7 characters
  files      TEXT NOT NULL,        -- JSON [{path, sha256, size}]
  created_by TEXT,
  created_at INTEGER
);
CREATE TABLE IF NOT EXISTS pico_blobs (
  sha256 TEXT PRIMARY KEY,
  data   TEXT NOT NULL             -- base64
);
CREATE TABLE IF NOT EXISTS pico_targets (
  uid     TEXT PRIMARY KEY,        -- a bin's uid, or "*" for every bin without its own
  version TEXT NOT NULL,
  set_by  TEXT,
  set_at  INTEGER
);

-- Calibrate mode (the teacher's Calibrate page): one row with the teacher's numbers and whether
-- the mode is on, and what each bin last reported about its calibration (its cal.json, the raw
-- points it took, anything it refused). See src/cal.js and lib/calmode.py.
CREATE TABLE IF NOT EXISTS cal_mode (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  session INTEGER NOT NULL DEFAULT 0,
  mode    TEXT NOT NULL DEFAULT 'off',   -- off | base | short
  until   INTEGER NOT NULL DEFAULT 0,
  uids    TEXT,                          -- JSON array of bins, NULL = every bin
  cfg     TEXT,                          -- JSON, the teacher's numbers
  set_by  TEXT,
  set_at  INTEGER
);
CREATE TABLE IF NOT EXISTS bin_cal (
  uid     TEXT PRIMARY KEY,
  session INTEGER,
  mode    TEXT,
  data    TEXT,                          -- JSON, the board's cal.json
  pts     TEXT,                          -- JSON, raw points taken in the board's last session
  notes   TEXT,                          -- JSON, points it refused and why
  edge    TEXT,
  seen_at INTEGER
);

-- The class lists (the Classes page, src/classes.js): which team of which class has which Pico.
-- grp is the group (1, 2, ...); tbin the number the teacher gave the bin; bin is the Pico's number
-- (on its lid), in one row only.
CREATE TABLE IF NOT EXISTS classes (
  teacher    TEXT NOT NULL,
  period     INTEGER NOT NULL,
  grp        INTEGER NOT NULL,
  tbin       INTEGER,
  team       TEXT,
  bin        INTEGER,
  updated_at INTEGER,
  updated_by TEXT,
  PRIMARY KEY (teacher, period, grp)
);
CREATE UNIQUE INDEX IF NOT EXISTS classes_bin ON classes (bin) WHERE bin IS NOT NULL;

-- Feeding and weighing (src/care.js): one row per event, by the Pico's number (bin), with the class it
-- was in then. kind 'feed' (food, grams), 'weigh' (the whole bin, grams) or 'condition' (the worms, 1-5
-- stars, rater 'kids' or 'teacher': a teacher's rating is never shown to a team) or 'lid' (the bin saw its lid
-- come off: at = when, secs = how long; from the bin itself, src/care.js lidStatements); day is the local date.
CREATE TABLE IF NOT EXISTS care (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  bin      INTEGER NOT NULL,
  kind     TEXT NOT NULL,
  day      TEXT NOT NULL,
  food     TEXT,
  grams    REAL,
  stars    INTEGER,
  rater    TEXT,
  secs     INTEGER,
  note     TEXT,
  teacher  TEXT,
  period   INTEGER,
  grp      INTEGER,
  team     TEXT,
  by_name  TEXT,
  by_team  INTEGER,
  at       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS care_bin_day ON care (bin, day);
-- a lid opening is logged once, by the bin's own clock (at = when it came off); its length fills in later
CREATE UNIQUE INDEX IF NOT EXISTS care_lid ON care (bin, at) WHERE kind = 'lid';

-- What the database costs, by day (UTC) and kind of request: rows read and written, as D1 counts
-- them (src/meter.js adds its sums here about every 5 minutes). GET /api/admin/dbcost.
CREATE TABLE IF NOT EXISTS db_cost (
  day          TEXT NOT NULL,
  route        TEXT NOT NULL,     -- "POST /v1/edge/snapshot", "GET /api/now", "cron", ...
  n            INTEGER NOT NULL DEFAULT 0,
  rows_read    INTEGER NOT NULL DEFAULT 0,
  rows_written INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, route)
);

-- The wall's published quick filters (src/filters.js): a name and the conditions, as the wall's
-- advanced filter panel builds them. Everyone gets them in a dropdown on the wall.
CREATE TABLE IF NOT EXISTS wall_filters (
  name   TEXT PRIMARY KEY,
  def    TEXT NOT NULL,           -- JSON {root: group}
  set_by TEXT,
  set_at INTEGER
);

-- The parts each bin has ever had answering (src/parts.js): a part that is not there is told apart
-- from one that stopped (only the second is a warning). A snapshot adds a part the first time it
-- answers on a bin.
CREATE TABLE IF NOT EXISTS bin_parts (
  uid      TEXT NOT NULL,
  part     TEXT NOT NULL,       -- as the board names it: "BME280 out (0x77)", "DS18B20 bus (GP22)", ...
  first_ok INTEGER,
  PRIMARY KEY (uid, part)
);
-- Once, while it is empty: what the chart history shows each bin had (a reading only that part
-- gives), so a sensor that died before this table existed is still known to have been there.
WITH h AS MATERIALIZED (
  SELECT uid,
    MIN(CASE WHEN json_extract(data, '$.in_temp_c') IS NOT NULL OR json_extract(data, '$.in_hum_pct') IS NOT NULL THEN ts END) AS bme_in,
    MIN(CASE WHEN json_extract(data, '$.out_temp_c') IS NOT NULL OR json_extract(data, '$.out_hum_pct') IS NOT NULL THEN ts END) AS bme_out,
    MIN(CASE WHEN json_extract(data, '$.probe_temps_c_0') IS NOT NULL THEN ts END) AS ds18,
    MIN(CASE WHEN json_extract(data, '$.surface_mm') IS NOT NULL OR json_extract(data, '$.surface_raw_mm') IS NOT NULL THEN ts END) AS vl53,
    MIN(CASE WHEN json_extract(data, '$.moist1_pct') IS NOT NULL THEN ts END) AS moist
  FROM rollups WHERE NOT EXISTS (SELECT 1 FROM bin_parts) GROUP BY uid)
INSERT OR IGNORE INTO bin_parts (uid, part, first_ok)
  SELECT uid, 'BME280 in (0x76)', bme_in FROM h WHERE bme_in IS NOT NULL
  UNION ALL SELECT uid, 'BME280 out (0x77)', bme_out FROM h WHERE bme_out IS NOT NULL
  UNION ALL SELECT uid, 'DS18B20 bus (GP22)', ds18 FROM h WHERE ds18 IS NOT NULL
  UNION ALL SELECT uid, 'VL53L0X compaction (0x29)', vl53 FROM h WHERE vl53 IS NOT NULL
  UNION ALL SELECT uid, 'moisture probe (GP26)', moist FROM h WHERE moist IS NOT NULL;

-- The newspaper's finished days (src/news.js): each bin's day summed up once, so a week of history
-- costs a few hundred rows. uid '*' marks a day as done even when no bin reported.
CREATE TABLE IF NOT EXISTS bin_days (
  uid  TEXT NOT NULL,
  day  TEXT NOT NULL,          -- YYYY-MM-DD in the school's time zone
  data TEXT NOT NULL,          -- JSON {metric: {min, avg, max, n, tmin, tmax, g}}
  PRIMARY KEY (day, uid)
);

-- The newspaper's running sums, added to as the readings arrive (src/news.js addToNews): one row per
-- school day per Burrow, so the paper reads a handful of rows for a whole week, never the readings.
-- acc: JSON {uid: {metric: {min, max, sum, n, tmin, tmax, g}}}; v counts updates (two writers never
-- lose each other's sums). day '#since' holds when the sums began: a day that started after it is whole.
CREATE TABLE IF NOT EXISTS news_acc (
  day  TEXT NOT NULL,
  src  TEXT NOT NULL,
  acc  TEXT NOT NULL,
  v    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, src)
);

-- Which pages are popular (src/hits.js): views by day, page and key (a newspaper's class), never by person.
CREATE TABLE IF NOT EXISTS page_views (
  day  TEXT NOT NULL,
  path TEXT NOT NULL,           -- "/news", "/bin/*", "/admin/edges" ...
  key  TEXT NOT NULL DEFAULT '',
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, key)
);

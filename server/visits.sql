-- Only sums: how often something happened on a day, never who did it.
CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL, source TEXT NOT NULL, event TEXT NOT NULL, detail TEXT NOT NULL,
  country TEXT NOT NULL, device TEXT NOT NULL, language TEXT NOT NULL, times INTEGER NOT NULL,
  PRIMARY KEY (day, source, event, detail, country, device, language)
) WITHOUT ROWID;

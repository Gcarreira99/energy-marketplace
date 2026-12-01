// SQLite and Postgres name their timestamp types differently. The driver is
// chosen from DATABASE_URL when the entities load, so the column type follows it.
export const usesPostgres = () => Boolean(process.env.DATABASE_URL);

export const dateTimeColumn = usesPostgres() ? "timestamptz" : "datetime";

import { db } from './db';

/** Job applications hold personal details, so they are kept only this long. */
export const KEEP_DAYS = 90;
export const deleteOldApplications = async () =>
  (await db().prepare('DELETE FROM applications WHERE created_at < unixepoch() - ?').bind(KEEP_DAYS * 86400).run()).meta.changes;

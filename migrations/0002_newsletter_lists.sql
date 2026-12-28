-- The Brevo lists a marketing email goes to: JSON array of {id, name}. Press releases use settings.brevo_list_id instead.
ALTER TABLE newsletters ADD COLUMN lists TEXT NOT NULL DEFAULT '[]';

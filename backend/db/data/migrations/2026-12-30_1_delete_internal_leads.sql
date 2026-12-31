-- Youth that staff already know have profiles; only public form submissions are leads.
DELETE FROM lead_notes
WHERE lead_id IN (SELECT id FROM leads WHERE origin = 'internal');

DELETE FROM leads
WHERE origin = 'internal';

-- One Leads page remains, so it keeps one set of saved filters.
DELETE FROM user_preferences
WHERE preference_key = 'internal-leads-preferences';

UPDATE user_preferences
SET preference_key = 'lead-preferences'
WHERE preference_key = 'external-leads-preferences';

ALTER TABLE programs RENAME COLUMN kind TO type;
ALTER TABLE programs RENAME CONSTRAINT programs_kind_check TO programs_type_check;
ALTER TABLE programs RENAME CONSTRAINT programs_kind_settings_check TO programs_type_settings_check;

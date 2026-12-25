-- The frame of level 16 is named by what it shows (CW-22). It was called "Gem frame" from the time when the product had
-- gems, which are gone (ADR-760, 0164); its picture is a band of emerald.
--
-- Only the two names change: the id, the art, the level that gives it and everybody who owns or wears it stay. An admin
-- can rename an item in the console; a frame whose name is no longer the first one keeps the name the admin gave it.
SET LOCAL lock_timeout = '10s';

UPDATE item SET name_ar = 'إطار الزمرد', name_en = 'Emerald frame'
WHERE id = 'level-16' AND name_ar = 'إطار الجوهرة' AND name_en = 'Gem frame';

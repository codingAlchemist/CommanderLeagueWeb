-- Replace legacy codes before enforcing the six-character limit.
LOCK TABLE games IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  game_row RECORD;
  candidate TEXT;
  attempts INTEGER;
BEGIN
  FOR game_row IN SELECT id FROM games WHERE char_length(join_code) > 6 LOOP
    attempts := 0;
    LOOP
      attempts := attempts + 1;
      IF attempts > 1000 THEN
        RAISE EXCEPTION 'Unable to generate a unique join code for game %', game_row.id;
      END IF;

      SELECT string_agg(
        substr('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
               floor(random() * 62)::integer + 1, 1),
        '' ORDER BY n
      )
      INTO candidate
      FROM generate_series(1, 6) AS s(n);

      EXIT WHEN NOT EXISTS (SELECT 1 FROM games WHERE join_code = candidate);
    END LOOP;

    UPDATE games SET join_code = candidate WHERE id = game_row.id;
  END LOOP;
END;
$$;

ALTER TABLE games ADD CONSTRAINT games_join_code_max_length CHECK (char_length(join_code) <= 6);

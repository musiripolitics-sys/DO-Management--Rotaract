-- ═══════════════════════════════════════════════════════════════
-- Half-Yearly Awards
-- Run once in the Supabase SQL editor. Safe to re-run.
-- Needs: schema_clubs.sql, schema_secretary_projects.sql
--
-- The super admin / DRR create an awards event with categories and a
-- nomination window. Each club's President or Secretary picks ONE of
-- the club's projects reported for that half-year, per category, until
-- the closing date.
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.award_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  description TEXT,
  opens_on    DATE NOT NULL,   -- first day clubs can nominate (IST)
  closes_on   DATE NOT NULL,   -- last day clubs can nominate, inclusive (IST)
  half_start  DATE NOT NULL,   -- half-year being awarded: 1 Jan or 1 Jul
  created_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL, -- null = super admin
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (closes_on >= opens_on)
);

-- Upgrade path if an earlier version of this file was already run:
-- existing events are assigned the half-year they open in.
ALTER TABLE public.award_events ADD COLUMN IF NOT EXISTS half_start DATE;
UPDATE public.award_events
  SET half_start = make_date(
    EXTRACT(YEAR FROM opens_on)::int,
    CASE WHEN EXTRACT(MONTH FROM opens_on) <= 6 THEN 1 ELSE 7 END, 1)
  WHERE half_start IS NULL;
ALTER TABLE public.award_events ALTER COLUMN half_start SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.award_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES public.award_events(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Optional: limit a category to one Rotaract avenue (e.g. 'Community Service').
-- NULL = projects from any avenue can be nominated.
ALTER TABLE public.award_categories ADD COLUMN IF NOT EXISTS avenue TEXT;

CREATE INDEX IF NOT EXISTS idx_award_categories_event ON public.award_categories(event_id);

CREATE TABLE IF NOT EXISTS public.award_nominations (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id  UUID NOT NULL REFERENCES public.award_categories(id) ON DELETE CASCADE,
  club_id      UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  project_id   UUID NOT NULL REFERENCES public.club_projects(id) ON DELETE CASCADE,
  nominated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  nominated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category_id, club_id)   -- one project per club per category
);
CREATE INDEX IF NOT EXISTS idx_award_nominations_club    ON public.award_nominations(club_id);
CREATE INDEX IF NOT EXISTS idx_award_nominations_project ON public.award_nominations(project_id);

-- RLS on with no policies: only the app's service-role client (which
-- bypasses RLS) can reach these tables. The public anon key cannot.
ALTER TABLE public.award_events      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.award_categories  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.award_nominations ENABLE ROW LEVEL SECURITY;

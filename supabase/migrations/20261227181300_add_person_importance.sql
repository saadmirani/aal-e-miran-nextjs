ALTER TABLE public.persons
ADD COLUMN IF NOT EXISTS is_important boolean NOT NULL DEFAULT false;

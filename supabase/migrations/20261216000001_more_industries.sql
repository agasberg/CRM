-- New industries (branche): Kister, Vinkasser, Osteplader.
-- Added before 'other', so "Andre" stays last when sorting by industry.
alter type public.industry add value if not exists 'coffins' before 'other';
alter type public.industry add value if not exists 'wine_boxes' before 'other';
alter type public.industry add value if not exists 'cheese_boards' before 'other';

-- "모름" in the hiring step filter (issue #2).
--
-- Each step can now be narrowed to any mix of three outcomes: the process includes it (p_steps),
-- the process is known and lacks it (p_no_steps), or the posting doesn't describe its process
-- (p_unknown_steps, new). 코딩테스트 없음 + 모름 finds postings known to have no coding test and
-- those that don't say; 있음 + 없음 finds every posting that describes its process. A step chosen
-- in all three lists, like one chosen in none, leaves every posting in.
-- A step chosen in p_steps or p_no_steps alone narrows as before, so an older web app that sends
-- only those gets the same results.

drop function public.search_jobs(text, text, boolean, text[], text[], integer, text[], integer, text[], text[], text[], text, boolean, integer, integer);

create function public.search_jobs(
  p_q text default null,
  p_exclude text default null,
  p_title_only boolean default false,
  p_regions text[] default null,
  p_districts text[] default null,
  p_years integer default null,
  p_sources text[] default null,
  p_days integer default null,            -- only postings listed within the last N days
  p_stacks text[] default null,           -- postings using any of these
  p_steps text[] default null,            -- steps a posting passes by including
  p_no_steps text[] default null,         -- steps it passes by describing its process without them
  p_unknown_steps text[] default null,    -- steps it passes by not describing its process
  p_sort text default 'latest',           -- latest | deadline
  p_dedupe boolean default true,
  p_page integer default 1,
  p_size integer default 30
) returns jsonb
language plpgsql stable set search_path = ''
as $$
declare
  today date := private.today_kst();
  page_no integer := greatest(coalesce(p_page, 1), 1);
  page_size integer := least(greatest(coalesce(p_size, 30), 1), 100);
  -- Chosen regions with no chosen district of their own count whole; the others only through their districts.
  whole_regions text[] := array(
    select r from unnest(p_regions) r
    where not exists (select 1 from unnest(p_districts) d where split_part(d, ' ', 1) = r)
  );
  -- Each step chosen in any of the three lists keeps only postings with one of the outcomes chosen for it.
  chosen_steps text[] := array(select distinct s from unnest(p_steps || p_no_steps || p_unknown_steps) s);
  result jsonb;
begin
  with wanted as materialized (
    select * from private.search_terms(p_q)
  ), unwanted as materialized (
    select * from private.search_terms(p_exclude)
  ), filtered as materialized (
    select j.id, j.source, j.source_rank, j.url, j.title, j.company, j.location_text, j.career, j.career_min, j.career_max,
           j.skills, j.stacks, j.categories, j.deadline, j.listed_at, j.dedupe_key
    from public.jobs j
    where (j.deadline is null or j.deadline >= today)
      and (coalesce(cardinality(p_sources), 0) = 0 or j.source = any (p_sources))
      and ((coalesce(cardinality(p_regions), 0) = 0 and coalesce(cardinality(p_districts), 0) = 0)
           or j.regions && whole_regions or j.districts && p_districts)
      and (p_years is null or ((j.career_min is null or j.career_min <= p_years)
                               and (j.career_max is null or j.career_max >= p_years)))
      and (coalesce(p_days, 0) <= 0 or j.listed_at >= today - p_days)
      and (coalesce(cardinality(p_stacks), 0) = 0 or j.stacks && p_stacks)
      and (cardinality(chosen_steps) = 0 or not exists (
        select 1 from unnest(chosen_steps) s
        where not case
          when j.process is null then s = any (coalesce(p_unknown_steps, '{}'))
          when s = any (j.process) then s = any (coalesce(p_steps, '{}'))
          else s = any (coalesce(p_no_steps, '{}'))
        end
      ))
      and not exists (
        select 1 from wanted t, lateral (
          select case when p_title_only then j.title_text else j.search_text end as haystack
        ) h
        where not (h.haystack like t.like_pattern and (t.regex is null or h.haystack ~ t.regex))
      )
      and not exists (
        select 1 from unwanted x
        where j.title_text like x.like_pattern and (x.regex is null or j.title_text ~ x.regex)
      )
  ), ranked as materialized (
    select f.*, row_number() over (
      partition by case when p_dedupe then f.dedupe_key else f.id::text end
      order by f.source_rank, f.id
    ) as copy_rank
    from filtered f
  ), page_rows as (
    select r.*, row_number() over (
      order by case when p_sort = 'deadline' then r.deadline end nulls last, r.listed_at desc nulls last, r.id desc
    ) as position
    from ranked r
    where r.copy_rank = 1
    order by position
    limit page_size offset (page_no - 1) * page_size
  )
  select jsonb_build_object(
    'total', (select count(*) from ranked where copy_rank = 1),
    'page', page_no,
    'size', page_size,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'source', p.source,
        'url', p.url,
        'title', p.title,
        'company', p.company,
        'location', p.location_text,
        'career', p.career,
        'career_min', p.career_min,
        'career_max', p.career_max,
        'skills', p.skills,
        'stacks', p.stacks,
        'categories', p.categories,
        'deadline', p.deadline,
        'days_left', p.deadline - today,
        'listed_at', p.listed_at,
        'is_new', coalesce(p.listed_at >= today - 2, false),
        'also_on', coalesce(a.also_on, '[]'::jsonb)
      ) order by p.position)
      from page_rows p
      left join lateral (
        select jsonb_agg(jsonb_build_object('id', o.id, 'source', o.source, 'url', o.url)
                         order by o.source_rank, o.id) as also_on
        from public.jobs o
        where p_dedupe and o.dedupe_key = p.dedupe_key and o.id <> p.id
          and (o.deadline is null or o.deadline >= today)
      ) a on true
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function
  public.search_jobs(text, text, boolean, text[], text[], integer, text[], integer, text[], text[], text[], text[], text, boolean, integer, integer)
  from public, anon;
grant execute on function
  public.search_jobs(text, text, boolean, text[], text[], integer, text[], integer, text[], text[], text[], text[], text, boolean, integer, integer)
  to authenticated;

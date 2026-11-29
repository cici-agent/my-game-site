create table public.homestead_loose_animals (
  id uuid primary key,
  origin uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chicken','cow','sheep','pig','duck')),
  animal jsonb not null check (jsonb_typeof(animal) = 'object' and octet_length(animal::text) < 2048),
  x double precision not null check (x between -340 and 340),
  z double precision not null check (z between -340 and 340),
  open boolean not null default true,
  claimed_by uuid
);
alter table public.homestead_loose_animals enable row level security;
revoke all on public.homestead_loose_animals from public, anon, authenticated;
grant select on public.homestead_loose_animals to authenticated;
grant insert (id,kind,animal,x,z) on public.homestead_loose_animals to authenticated;
grant update (x,z,open) on public.homestead_loose_animals to authenticated;
grant delete on public.homestead_loose_animals to authenticated;
create policy loose_animals_visible on public.homestead_loose_animals for select to authenticated
  using (open or origin = (select auth.uid()) or claimed_by = (select auth.uid()));
create policy loose_animals_publish on public.homestead_loose_animals for insert to authenticated
  with check (origin = (select auth.uid()));
create policy loose_animals_move on public.homestead_loose_animals for update to authenticated
  using (origin = (select auth.uid()) and claimed_by is null)
  with check (origin = (select auth.uid()) and claimed_by is null);
create policy loose_animals_cleanup on public.homestead_loose_animals for delete to authenticated
  using (origin = (select auth.uid()) and not open);
create index homestead_loose_animals_origin_idx on public.homestead_loose_animals(origin);
create index homestead_loose_animals_claimed_idx on public.homestead_loose_animals(claimed_by) where claimed_by is not null;
create schema homestead_internal;
revoke all on schema homestead_internal from public;
grant usage on schema homestead_internal to authenticated;
create function homestead_internal.claim_loose_animal(animal_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  with claimed as (
    update public.homestead_loose_animals
       set open = false, claimed_by = (select auth.uid())
       where id = animal_id and open and claimed_by is null and (select auth.uid()) is not null
       returning id, kind, animal, x, z
  )
  select to_jsonb(claimed) from claimed
  union all
  select jsonb_build_object('id', a.id, 'kind', a.kind, 'animal', a.animal, 'x', a.x, 'z', a.z)
    from public.homestead_loose_animals a
    where a.id = animal_id and a.claimed_by = (select auth.uid())
      and not exists (select 1 from claimed);
$$;
revoke all on function homestead_internal.claim_loose_animal(uuid) from public;
grant execute on function homestead_internal.claim_loose_animal(uuid) to authenticated;
create function public.claim_homestead_loose_animal(animal_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select homestead_internal.claim_loose_animal(animal_id);
$$;
revoke all on function public.claim_homestead_loose_animal(uuid) from public, anon;
grant execute on function public.claim_homestead_loose_animal(uuid) to authenticated;

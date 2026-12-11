-- Pino de handout fora da grade: a posição é um ponto livre do mapa
-- (coordenada axial fracionária), não o centro de um hex.

begin;

alter table public.vtt_handout_pinos
  alter column q type double precision,
  alter column r type double precision;

drop function if exists public.handout_pino_por(uuid, uuid, int, int);
drop function if exists public.handout_pinos_da_cena(uuid);
create or replace function public.handout_pinos_da_cena(p_scene uuid)
returns table (id uuid, entry_id uuid, titulo text, pele text, q double precision, r double precision, visivel boolean, abriram uuid[], eu_tenho boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.entry_id, e.titulo, e.handout->>'pele', p.q, p.r, p.visivel,
         (select coalesce(array_agg(en.personagens[1]), '{}') from public.campaign_handout_entregas en
           where en.entry_id = p.entry_id and en.modo = 'aberto' and cardinality(en.personagens) > 0),
         exists (select 1 from public.campaign_handout_posse po
                  where po.entry_id = p.entry_id and po.character_id in (select public.handout_meus_pjs(p.campaign_id)))
    from public.vtt_handout_pinos p
    join public.campaign_narrative_entries e on e.id = p.entry_id and e.excluida_em is null
   where p.scene_id = p_scene
     and (public.is_campaign_owner(p.campaign_id)
          or (p.visivel and public.vtt_pode_ver_cena(p.scene_id, auth.uid())))
$$;
revoke all on function public.handout_pinos_da_cena(uuid) from public, anon;
grant execute on function public.handout_pinos_da_cena(uuid) to authenticated;

-- Narrador: pôr (ou mover) o pino. Pôr de novo na mesma cena só move.
create or replace function public.handout_pino_por(p_entry uuid, p_scene uuid, p_q double precision, p_r double precision) returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare cid uuid; tipo_e text; cena_cid uuid; pid uuid;
begin
  select campaign_id, tipo into cid, tipo_e from public.campaign_narrative_entries where id = p_entry and excluida_em is null;
  if cid is null or tipo_e <> 'handout' then raise exception 'Handout não encontrado.' using errcode = 'P0002'; end if;
  if not public.is_campaign_owner(cid) then raise exception 'Só o narrador põe handouts no mapa.' using errcode = '42501'; end if;
  select campaign_id into cena_cid from public.vtt_scenes where id = p_scene;
  if cena_cid is distinct from cid then raise exception 'Cena não encontrada.' using errcode = 'P0002'; end if;
  insert into public.vtt_handout_pinos(campaign_id, scene_id, entry_id, q, r)
    values (cid, p_scene, p_entry, p_q, p_r)
    on conflict (scene_id, entry_id) do update set q = excluded.q, r = excluded.r
    returning id into pid;
  return pid;
end $$;
revoke all on function public.handout_pino_por(uuid, uuid, double precision, double precision) from public, anon;
grant execute on function public.handout_pino_por(uuid, uuid, double precision, double precision) to authenticated;

commit;

-- =====================================================================
-- Área explorada por cena
--
-- O que qualquer personagem do grupo viu fica lembrado, célula a célula,
-- por cena e entre sessões. O jogador vê o explorado esmaecido e sem
-- tokens. Só o narrador esquece. Escrita só pelas funções; as células
-- novas e o "esquecer" vão para a mesa pelo canal das paredes.
-- =====================================================================
begin;

create table public.vtt_scene_explored (
  scene_id    uuid not null,
  campaign_id uuid not null,
  q           integer not null,
  r           integer not null,
  created_at  timestamptz not null default now(),
  primary key (scene_id, q, r),
  constraint vtt_scene_explored_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
comment on table public.vtt_scene_explored is
  'Células que algum personagem do grupo já viu nesta cena (visão ligada). Escrita só pelas funções vtt_marcar_explorado e vtt_esquecer_explorado.';

alter table public.vtt_scene_explored enable row level security;
revoke all on public.vtt_scene_explored from anon, authenticated;
grant select on public.vtt_scene_explored to authenticated;
create policy vtt_scene_explored_select on public.vtt_scene_explored for select to authenticated
  using (public.vtt_pode_ver_cena(scene_id));
create trigger vtt_congela_vtt_scene_explored before insert or update or delete on public.vtt_scene_explored
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

-- Quem vê a cena soma o que os personagens viram. Só células dentro da
-- cena, só com a visão ligada. As novas vão para a mesa pelo canal das
-- paredes (evento explored_changed), já com as células.
create function public.vtt_marcar_explorado(p_scene_id uuid, p_celulas jsonb) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cena  public.vtt_scenes;
  v_novas jsonb;
  v_total integer;
begin
  select * into v_cena from public.vtt_scenes where id = p_scene_id;
  if v_cena.id is null or not public.vtt_pode_ver_cena(p_scene_id) then
    raise exception 'Cena indisponível.' using errcode = '42501';
  end if;
  if not v_cena.visao_ligada then
    return 0;
  end if;
  if jsonb_typeof(p_celulas) <> 'array' or jsonb_array_length(p_celulas) > 5000 then
    raise exception 'Lista de células inválida.' using errcode = 'invalid_parameter_value';
  end if;
  with entrada as (
    select (c->>0)::integer as q, (c->>1)::integer as r
      from jsonb_array_elements(p_celulas) c
     where jsonb_typeof(c) = 'array' and jsonb_array_length(c) = 2
  ), validas as (
    select distinct q, r from entrada
     where r >= 0 and r < v_cena.altura
       and q + floor(r / 2.0)::integer >= 0 and q + floor(r / 2.0)::integer < v_cena.largura
  ), inseridas as (
    insert into public.vtt_scene_explored (scene_id, campaign_id, q, r)
    select p_scene_id, v_cena.campaign_id, q, r from validas
    on conflict do nothing
    returning q, r
  )
  select coalesce(jsonb_agg(jsonb_build_array(q, r)), '[]'::jsonb), count(*) into v_novas, v_total from inseridas;
  if v_total > 0 then
    perform realtime.send(
      jsonb_build_object('v', 1, 'sceneId', p_scene_id::text, 'celulas', v_novas),
      'explored_changed',
      'campaign:' || v_cena.campaign_id::text || ':scene:' || p_scene_id::text || ':vtt:walls-changed',
      true
    );
  end if;
  return v_total;
end $$;
revoke all on function public.vtt_marcar_explorado(uuid, jsonb) from public, anon;
grant execute on function public.vtt_marcar_explorado(uuid, jsonb) to authenticated;

-- Só o narrador esquece o explorado.
create function public.vtt_esquecer_explorado(p_scene_id uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_campanha uuid;
  v_total    integer;
begin
  select campaign_id into v_campanha from public.vtt_scenes where id = p_scene_id;
  if v_campanha is null or not public.is_campaign_owner(v_campanha, auth.uid()) or not public.vtt_pode_interagir_cena(p_scene_id) then
    raise exception 'Só o narrador esquece o explorado.' using errcode = '42501';
  end if;
  delete from public.vtt_scene_explored where scene_id = p_scene_id;
  get diagnostics v_total = row_count;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', p_scene_id::text, 'esquecer', true),
    'explored_changed',
    'campaign:' || v_campanha::text || ':scene:' || p_scene_id::text || ':vtt:walls-changed',
    true
  );
  return v_total;
end $$;
revoke all on function public.vtt_esquecer_explorado(uuid) from public, anon;
grant execute on function public.vtt_esquecer_explorado(uuid) to authenticated;

commit;

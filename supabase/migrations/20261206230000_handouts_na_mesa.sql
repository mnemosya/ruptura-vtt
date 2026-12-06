-- Organizador, fase 7 (Handouts na mesa): o lado do jogador, o aviso em
-- tempo real e o pino de handout no mapa.
--
-- O jogador nunca lê `campaign_narrative_entries` direto (é do narrador):
-- tudo passa por funções que conferem se um personagem dele tem o handout.

-- ── Aviso em tempo real ──────────────────────────────────────────────
-- Cada entrega avisa a mesa. A carga só tem ids; o conteúdo o jogador lê
-- depois, por `handout_ler`, que confere a posse.
create or replace function public.handout_canal_autorizado(p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    public.is_campaign_member(
      (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):vtt:handouts$'))[1]::uuid
    ),
    false
  );
$$;
revoke all on function public.handout_canal_autorizado(text) from public;
grant execute on function public.handout_canal_autorizado(text) to authenticated;

drop policy if exists campaign_members_receive_handouts on realtime.messages;
create policy campaign_members_receive_handouts on realtime.messages for select to authenticated
  using (public.handout_canal_autorizado(realtime.topic()));

create or replace function public.handout_avisar_entrega() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform realtime.send(
    jsonb_build_object('v', 1, 'tipo', 'entrega', 'entregaId', new.id, 'entryId', new.entry_id,
      'modo', new.modo, 'personagens', to_jsonb(new.personagens), 'grupo', new.grupo),
    'handout',
    'campaign:' || new.campaign_id::text || ':vtt:handouts',
    true
  );
  return null;
end $$;
drop trigger if exists handout_avisar_entrega on public.campaign_handout_entregas;
create trigger handout_avisar_entrega after insert on public.campaign_handout_entregas
  for each row execute function public.handout_avisar_entrega();

-- ── O que o jogador tem ──────────────────────────────────────────────
-- Personagens PJ que esta conta controla na campanha.
create or replace function public.handout_meus_pjs(p_campaign_id uuid) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select cc.character_id from public.character_controllers cc
   where cc.campaign_id = p_campaign_id and cc.user_id = auth.uid()
     and cc.character_id in (select public.handout_pjs_da_campanha(p_campaign_id))
$$;
revoke all on function public.handout_meus_pjs(uuid) from public, anon;
grant execute on function public.handout_meus_pjs(uuid) to authenticated;

-- "Sessão N" como o Organizador numera: páginas de sessão que contam, pela data.
create or replace function public.handout_sessao_numero(p_session uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select (select count(*)::int from public.campaign_narrative_entries s2
           where s2.campaign_id = s1.campaign_id and s2.tipo = 'sessao' and not s2.nao_conta and s2.excluida_em is null
             and coalesce(s2.acontecida_em, s2.criado_em) <= coalesce(s1.acontecida_em, s1.criado_em))
    from public.campaign_narrative_entries s1
   where s1.online_session_id = p_session and s1.tipo = 'sessao' and not s1.nao_conta and s1.excluida_em is null
   limit 1
$$;
revoke all on function public.handout_sessao_numero(uuid) from public, anon;
grant execute on function public.handout_sessao_numero(uuid) to authenticated;

-- Handouts que algum personagem meu tem, com quem e como chegou.
drop function if exists public.handout_meus(uuid);
create or replace function public.handout_meus(p_campaign_id uuid)
returns table (entry_id uuid, titulo text, pele text, personagens uuid[], modo text, recebido_em timestamptz, visto boolean, sessao_numero int)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.entry_id, e.titulo, e.handout->>'pele', array_agg(p.character_id order by p.recebido_em),
         (array_agg(en.modo order by p.recebido_em desc))[1],
         max(p.recebido_em), bool_and(p.visto_em is not null),
         public.handout_sessao_numero((array_agg(en.session_id order by p.recebido_em desc))[1])
    from public.campaign_handout_posse p
    join public.campaign_narrative_entries e on e.id = p.entry_id
    left join public.campaign_handout_entregas en on en.id = p.entrega_id
   where p.campaign_id = p_campaign_id
     and p.character_id in (select public.handout_meus_pjs(p_campaign_id))
   group by p.entry_id, e.titulo, e.handout->>'pele'
   order by max(p.recebido_em) desc
$$;
revoke all on function public.handout_meus(uuid) from public, anon;
grant execute on function public.handout_meus(uuid) to authenticated;

-- O documento, para quem tem (ou para o narrador). Quem recebeu sempre vê
-- a versão atual, inclusive com a página do narrador na lixeira (6.6).
create or replace function public.handout_ler(p_entry uuid)
returns table (entry_id uuid, titulo text, handout jsonb, personagens uuid[])
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare cid uuid; tipo_e text;
begin
  select e.campaign_id, e.tipo into cid, tipo_e from public.campaign_narrative_entries e where e.id = p_entry;
  if cid is null or tipo_e <> 'handout' then return; end if;
  if public.is_campaign_owner(cid) then
    return query select e.id, e.titulo, e.handout, '{}'::uuid[] from public.campaign_narrative_entries e where e.id = p_entry;
    return;
  end if;
  return query
    select e.id, e.titulo, e.handout,
           (select coalesce(array_agg(p.character_id), '{}') from public.campaign_handout_posse p
             where p.entry_id = p_entry and p.character_id in (select public.handout_meus_pjs(cid)))
      from public.campaign_narrative_entries e
     where e.id = p_entry
       and exists (select 1 from public.campaign_handout_posse p
                    where p.entry_id = p_entry and p.character_id in (select public.handout_meus_pjs(cid)));
end $$;
revoke all on function public.handout_ler(uuid) from public, anon;
grant execute on function public.handout_ler(uuid) to authenticated;

-- Já vi: some do aviso "Enquanto você estava fora".
create or replace function public.handout_marcar_visto(p_campaign_id uuid, p_entries uuid[]) returns void
language sql volatile security definer set search_path = public, pg_temp as $$
  update public.campaign_handout_posse set visto_em = now()
   where campaign_id = p_campaign_id and visto_em is null
     and entry_id = any(p_entries)
     and character_id in (select public.handout_meus_pjs(p_campaign_id));
$$;
revoke all on function public.handout_marcar_visto(uuid, uuid[]) from public, anon;
grant execute on function public.handout_marcar_visto(uuid, uuid[]) to authenticated;

-- ── Pino de handout no mapa (K) ──────────────────────────────────────
create table if not exists public.vtt_handout_pinos (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  scene_id uuid not null references public.vtt_scenes(id) on delete cascade,
  entry_id uuid not null references public.campaign_narrative_entries(id) on delete cascade,
  q int not null,
  r int not null,
  -- Nasce escondido: laranja, só o narrador vê.
  visivel boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (scene_id, entry_id)
);
create index if not exists vtt_handout_pinos_cena on public.vtt_handout_pinos(scene_id);
alter table public.vtt_handout_pinos enable row level security;
drop policy if exists vtt_handout_pinos_narrador on public.vtt_handout_pinos;
create policy vtt_handout_pinos_narrador on public.vtt_handout_pinos
  for select to authenticated using (public.is_campaign_owner(campaign_id));
grant select on public.vtt_handout_pinos to authenticated;

create or replace function public.handout_pinos_canal_autorizado(p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    public.is_campaign_member(
      (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):vtt:handout-pinos$'))[1]::uuid
    ),
    false
  );
$$;
revoke all on function public.handout_pinos_canal_autorizado(text) from public;
grant execute on function public.handout_pinos_canal_autorizado(text) to authenticated;
drop policy if exists campaign_members_receive_handout_pinos on realtime.messages;
create policy campaign_members_receive_handout_pinos on realtime.messages for select to authenticated
  using (public.handout_pinos_canal_autorizado(realtime.topic()));

create or replace function public.handout_avisar_pinos() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.vtt_handout_pinos;
begin
  if tg_op = 'DELETE' then v := old; else v := new; end if;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', v.scene_id),
    'pinos',
    'campaign:' || v.campaign_id::text || ':vtt:handout-pinos',
    true
  );
  return null;
end $$;
drop trigger if exists handout_avisar_pinos on public.vtt_handout_pinos;
create trigger handout_avisar_pinos after insert or update or delete on public.vtt_handout_pinos
  for each row execute function public.handout_avisar_pinos();

-- Pinos da cena: o narrador vê todos; o jogador, os visíveis de uma cena
-- que ele vê. O nome aparece no hover, para os dois.
drop function if exists public.handout_pinos_da_cena(uuid);
create or replace function public.handout_pinos_da_cena(p_scene uuid)
returns table (id uuid, entry_id uuid, titulo text, pele text, q int, r int, visivel boolean, abriram uuid[], eu_tenho boolean)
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
create or replace function public.handout_pino_por(p_entry uuid, p_scene uuid, p_q int, p_r int) returns uuid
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
revoke all on function public.handout_pino_por(uuid, uuid, int, int) from public, anon;
grant execute on function public.handout_pino_por(uuid, uuid, int, int) to authenticated;

-- Narrador: mostrar/esconder (p_visivel) ou tirar do mapa (null).
-- Tirar o pino não tira o handout de quem já abriu (6.4).
create or replace function public.handout_pino_mudar(p_pino uuid, p_visivel boolean) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare cid uuid;
begin
  select campaign_id into cid from public.vtt_handout_pinos where id = p_pino;
  if cid is null then return; end if;
  if not public.is_campaign_owner(cid) then raise exception 'Só o narrador muda o pino.' using errcode = '42501'; end if;
  if p_visivel is null then delete from public.vtt_handout_pinos where id = p_pino;
  else update public.vtt_handout_pinos set visivel = p_visivel where id = p_pino; end if;
end $$;
revoke all on function public.handout_pino_mudar(uuid, boolean) from public, anon;
grant execute on function public.handout_pino_mudar(uuid, boolean) to authenticated;

-- Jogador: abrir pelo pino. O personagem de quem abriu guarda o handout.
create or replace function public.handout_abrir_pino(p_pino uuid) returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare pin public.vtt_handout_pinos; meus uuid[]; novos uuid[]; eid uuid; sid uuid;
begin
  select * into pin from public.vtt_handout_pinos where id = p_pino;
  if pin.id is null or not pin.visivel or not public.vtt_pode_ver_cena(pin.scene_id, auth.uid()) then
    raise exception 'Este handout não está mais no mapa.' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(x), '{}') into meus from public.handout_meus_pjs(pin.campaign_id) x;
  select coalesce(array_agg(x), '{}') into novos from unnest(meus) x
   where not exists (select 1 from public.campaign_handout_posse p where p.entry_id = pin.entry_id and p.character_id = x);
  if cardinality(novos) = 0 then return pin.entry_id; end if;
  select id into sid from public.campaign_online_sessions
   where campaign_id = pin.campaign_id and ended_at is null order by started_at desc limit 1;
  insert into public.campaign_handout_entregas(campaign_id, entry_id, modo, personagens, grupo, session_id, criado_por)
    values (pin.campaign_id, pin.entry_id, 'aberto', novos, false, sid, auth.uid())
    returning id into eid;
  insert into public.campaign_handout_posse(entry_id, character_id, campaign_id, entrega_id, visto_em)
    select pin.entry_id, x, pin.campaign_id, eid, now() from unnest(novos) x
    on conflict do nothing;
  return pin.entry_id;
end $$;
revoke all on function public.handout_abrir_pino(uuid) from public, anon;
grant execute on function public.handout_abrir_pino(uuid) to authenticated;

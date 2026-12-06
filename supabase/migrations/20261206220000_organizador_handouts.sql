-- Organizador, Parte 5 (Handouts): documento com pele, entregas e quem tem.
--
-- Handout é prop: não tem Privada/Pública. Quem vê é quem recebeu, e o
-- que foi entregue não volta (6.6). O lado do jogador (ler, aviso "Você
-- recebeu", pino no mapa) chega na fase 7; aqui só o narrador escreve.

-- O documento do handout: { pele, aj, f, doc }. As outras páginas seguem em `blocos`.
alter table public.campaign_narrative_entries add column if not exists handout jsonb;

-- Cada vez que o handout chegou a alguém (6.5).
create table if not exists public.campaign_handout_entregas (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  entry_id uuid not null references public.campaign_narrative_entries(id) on delete cascade,
  modo text not null check (modo in ('mostrado', 'entregue', 'liberado', 'mapa', 'aberto')),
  -- Quem passou a ter com esta entrega.
  personagens uuid[] not null default '{}',
  grupo boolean not null default false,
  session_id uuid references public.campaign_online_sessions(id) on delete set null,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);
create index if not exists campaign_handout_entregas_entry on public.campaign_handout_entregas(entry_id, criado_em);
create index if not exists campaign_handout_entregas_sessao on public.campaign_handout_entregas(session_id) where session_id is not null;

-- Quem tem o handout: um personagem, uma linha, para sempre.
create table if not exists public.campaign_handout_posse (
  entry_id uuid not null references public.campaign_narrative_entries(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  entrega_id uuid references public.campaign_handout_entregas(id) on delete set null,
  recebido_em timestamptz not null default now(),
  visto_em timestamptz,
  primary key (entry_id, character_id)
);
create index if not exists campaign_handout_posse_personagem on public.campaign_handout_posse(character_id);

alter table public.campaign_handout_entregas enable row level security;
alter table public.campaign_handout_posse enable row level security;

drop policy if exists handout_entregas_narrador on public.campaign_handout_entregas;
create policy handout_entregas_narrador on public.campaign_handout_entregas
  for select to authenticated using (public.is_campaign_owner(campaign_id));
drop policy if exists handout_posse_narrador on public.campaign_handout_posse;
create policy handout_posse_narrador on public.campaign_handout_posse
  for select to authenticated using (public.is_campaign_owner(campaign_id));
grant select on public.campaign_handout_entregas, public.campaign_handout_posse to authenticated;

-- PJs da campanha: fichas seladas que não são PN.
create or replace function public.handout_pjs_da_campanha(p_campaign_id uuid)
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.characters c
   where c.campaign_id = p_campaign_id
     and coalesce(c.status, '') <> 'removed'
     and c.archived_at is null
     and not (c.payload ? 'criacao_pendente')
     and coalesce(c.payload #>> '{metadados,tipo_personagem}', 'pj') <> 'pn'
$$;
revoke all on function public.handout_pjs_da_campanha(uuid) from public, anon;
grant execute on function public.handout_pjs_da_campanha(uuid) to authenticated;

-- Entregar, liberar ou mostrar ao grupo (6.4). Grava a entrega com quem
-- passou a ter e a sessão ao vivo, se houver. Quem já tinha não conta de novo.
create or replace function public.narrativa_entregar_handout(
  p_entry uuid, p_modo text, p_personagens uuid[], p_grupo boolean
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid; tipo_e text; sid uuid; alvo uuid[]; novos uuid[]; eid uuid;
begin
  select campaign_id, tipo into cid, tipo_e from public.campaign_narrative_entries where id = p_entry and excluida_em is null;
  if cid is null or tipo_e <> 'handout' then
    raise exception 'Handout não encontrado.' using errcode = 'P0002';
  end if;
  if not public.is_campaign_owner(cid) then
    raise exception 'Só o narrador entrega handouts.' using errcode = '42501';
  end if;
  if p_modo not in ('mostrado', 'entregue', 'liberado', 'mapa', 'aberto') then
    raise exception 'Modo de entrega inválido.' using errcode = '22023';
  end if;
  if p_grupo then
    select coalesce(array_agg(x), '{}') into alvo from public.handout_pjs_da_campanha(cid) x;
  else
    select coalesce(array_agg(x), '{}') into alvo
      from unnest(coalesce(p_personagens, '{}')) x
     where x in (select public.handout_pjs_da_campanha(cid));
  end if;
  select coalesce(array_agg(x), '{}') into novos from unnest(alvo) x
   where not exists (select 1 from public.campaign_handout_posse p where p.entry_id = p_entry and p.character_id = x);
  if cardinality(alvo) = 0 or (cardinality(novos) = 0 and p_modo <> 'mostrado') then
    raise exception 'Escolha quem ainda não tem o handout.' using errcode = '22023';
  end if;
  select id into sid from public.campaign_online_sessions
   where campaign_id = cid and ended_at is null order by started_at desc limit 1;
  insert into public.campaign_handout_entregas(campaign_id, entry_id, modo, personagens, grupo, session_id)
    values (cid, p_entry, p_modo, novos, coalesce(p_grupo, false), sid)
    returning id into eid;
  insert into public.campaign_handout_posse(entry_id, character_id, campaign_id, entrega_id)
    select p_entry, x, cid, eid from unnest(novos) x
    on conflict do nothing;
  return eid;
end;
$$;
revoke all on function public.narrativa_entregar_handout(uuid, text, uuid[], boolean) from public, anon;
grant execute on function public.narrativa_entregar_handout(uuid, text, uuid[], boolean) to authenticated;

-- Organizador, fase 5: sessões e PN/PJs (PRD, Partes 1 e 4).
begin;

-- ── Sessões ─────────────────────────────────────────────────────────
-- "Não conta" (sessão zero, teste): fica na lista, sem número.
alter table public.campaign_narrative_entries add column if not exists nao_conta boolean not null default false;
-- Sessão registrada à mão (presencial, outro programa): mesma estrutura
-- de uma online já encerrada, para a presença morar no mesmo lugar.
alter table public.campaign_online_sessions add column if not exists manual boolean not null default false;

-- Iniciar até 2 horas depois de encerrar retoma a mesma sessão (2.2).
create or replace function public.set_campaign_online_session(
  p_campaign_id uuid, p_online boolean, p_expected_session_id uuid
) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  active_id uuid;
  nova_id uuid;
  recente uuid;
begin
  perform 1 from public.campaigns where id = p_campaign_id for update;
  if not found or not public.is_campaign_owner(p_campaign_id) then
    raise exception 'Só o narrador pode iniciar ou encerrar a sessão.' using errcode = '42501';
  end if;
  if p_online is null then
    raise exception 'Estado de sessão inválido.' using errcode = '22023';
  end if;
  select id into active_id from public.campaign_online_sessions
    where campaign_id = p_campaign_id and ended_at is null;
  if p_online then
    if active_id is not null then return; end if;
    if p_expected_session_id is not null then
      raise exception 'A sessão mudou. Atualize antes de iniciar.' using errcode = '40001';
    end if;
    select id into recente from public.campaign_online_sessions
      where campaign_id = p_campaign_id and not manual and ended_at is not null
        and ended_at > clock_timestamp() - interval '2 hours'
      order by ended_at desc limit 1;
    if recente is not null then
      update public.campaign_online_sessions set ended_at = null where id = recente;
      nova_id := recente;
    else
      insert into public.campaign_online_sessions(campaign_id, started_by)
        values (p_campaign_id, auth.uid()) returning id into nova_id;
    end if;
    perform public.garantir_entrada_de_sessao(nova_id);
    insert into public.campaign_session_participants(session_id, user_id)
      values (nova_id, auth.uid()) on conflict do nothing;
  else
    if active_id is null then return; end if;
    if active_id is distinct from p_expected_session_id then
      raise exception 'A sessão mudou. Atualize antes de encerrar.' using errcode = '40001';
    end if;
    update public.campaign_online_sessions set ended_at = clock_timestamp() where id = active_id;
  end if;
  update public.campaigns set updated_at = clock_timestamp() where id = p_campaign_id;
end;
$$;

-- Registrar uma sessão que já aconteceu fora do VTT (2.3).
create or replace function public.narrativa_registrar_sessao(
  p_campaign_id uuid, p_inicio timestamptz, p_fim timestamptz, p_presentes uuid[]
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare sid uuid; eid uuid; u uuid;
begin
  if not public.is_campaign_owner(p_campaign_id) then
    raise exception 'Só o narrador registra sessões.' using errcode = '42501';
  end if;
  if p_inicio is null or p_inicio > clock_timestamp() then
    raise exception 'A sessão registrada à mão já aconteceu: escolha uma data no passado.' using errcode = '22023';
  end if;
  insert into public.campaign_online_sessions(campaign_id, started_by, started_at, ended_at, manual)
    values (p_campaign_id, auth.uid(), p_inicio, greatest(coalesce(p_fim, p_inicio), p_inicio), true)
    returning id into sid;
  eid := public.garantir_entrada_de_sessao(sid);
  insert into public.campaign_session_participants(session_id, user_id, primeiro_visto, ultimo_visto, origem)
    values (sid, auth.uid(), p_inicio, coalesce(p_fim, p_inicio), 'manual') on conflict do nothing;
  foreach u in array coalesce(p_presentes, '{}') loop
    if public.is_campaign_member(p_campaign_id, u) then
      insert into public.campaign_session_participants(session_id, user_id, primeiro_visto, ultimo_visto, origem)
        values (sid, u, p_inicio, coalesce(p_fim, p_inicio), 'manual') on conflict do nothing;
    end if;
  end loop;
  return eid;
end;
$$;
revoke all on function public.narrativa_registrar_sessao(uuid, timestamptz, timestamptz, uuid[]) from public, anon;
grant execute on function public.narrativa_registrar_sessao(uuid, timestamptz, timestamptz, uuid[]) to authenticated;

-- ── PN/PJs ──────────────────────────────────────────────────────────
-- Uma ficha, uma página (5.2).
create unique index if not exists campaign_narrative_entries_ficha_unica
  on public.campaign_narrative_entries (campaign_id, character_id) where character_id is not null;

-- Associar ficha a uma página (5.5): a página automática da ficha vai
-- para a lixeira e as menções a ela passam a apontar para esta.
create or replace function public.narrativa_associar_ficha(p_entry uuid, p_character uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.campaign_narrative_entries%rowtype; antiga uuid; nome text;
begin
  select * into e from public.campaign_narrative_entries where id = p_entry and excluida_em is null for update;
  if not found or not public.is_campaign_owner(e.campaign_id) then
    raise exception 'Só o narrador associa fichas.' using errcode = '42501';
  end if;
  if e.tipo <> 'npc' then
    raise exception 'Só páginas de PN/PJs têm ficha.' using errcode = '22023';
  end if;
  select name into nome from public.characters where id = p_character and campaign_id = e.campaign_id;
  if nome is null then
    raise exception 'Esta ficha não está na campanha.' using errcode = '22023';
  end if;
  select id into antiga from public.campaign_narrative_entries
    where campaign_id = e.campaign_id and character_id = p_character and id <> p_entry;
  if antiga is not null then
    update public.campaign_narrative_entries set character_id = null where id = antiga;
    if (select excluida_em from public.campaign_narrative_entries where id = antiga) is null then
      perform public.narrativa_excluir(antiga);
    end if;
    update public.campaign_narrative_entries
      set blocos = replace(blocos::text, antiga::text, p_entry::text)::jsonb
      where campaign_id = e.campaign_id and blocos is not null and blocos::text like '%' || antiga::text || '%';
  end if;
  update public.campaign_narrative_entries set character_id = p_character, titulo = nome where id = p_entry;
end;
$$;
revoke all on function public.narrativa_associar_ficha(uuid, uuid) from public, anon;
grant execute on function public.narrativa_associar_ficha(uuid, uuid) to authenticated;

commit;

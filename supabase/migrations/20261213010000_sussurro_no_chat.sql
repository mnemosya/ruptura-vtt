-- =====================================================================
-- Sussurro: mensagem do chat para UMA pessoa da mesa.
--
-- ── Por que ──────────────────────────────────────────────────────────
--
-- A janela Participantes ganhou "Sussurrar". Até aqui o chat só tinha
-- três visibilidades: `public`, `gm` (dono da mesa) e `private` (só
-- quem escreveu). Nenhuma delas chega a um jogador específico.
--
-- ── Regra ────────────────────────────────────────────────────────────
--
--   · `table_logs.recipient_user_id`: destinatário do sussurro. Só existe
--     em linha `private`; o resto da mesa continua sem enxergá-la.
--   · leitura: quem escreveu OU o destinatário — nem o dono da mesa lê o
--     sussurro entre dois jogadores (mesma regra do `private`, 20261018).
--   · escrita: só pela RPC `enviar_sussurro`, que valida autor, mesa,
--     destinatário membro ativo e diferente de quem envia. O INSERT
--     direto do dono (`table_logs_owner_insert`) não pode apontar para
--     quem não é da mesa.
--
-- Realtime avalia RLS por assinante, então o filtro vale ao vivo.
-- =====================================================================

begin;

alter table public.table_logs
  add column if not exists recipient_user_id uuid references auth.users (id) on delete set null;

alter table public.table_logs drop constraint if exists table_logs_sussurro_privado;
alter table public.table_logs
  add constraint table_logs_sussurro_privado
  check (recipient_user_id is null or visibility = 'private');

create index if not exists table_logs_recipient_idx
  on public.table_logs (campaign_id, recipient_user_id)
  where recipient_user_id is not null;

-- `alter policy` (e não drop/create): troca só a condição, sem janela
-- em que alguém fique sem policy de leitura.
alter policy table_logs_member_select on public.table_logs
  using (
    is_campaign_member(campaign_id)
    and (
      visibility = 'public'
      or created_by_user_id = (select auth.uid())
      or recipient_user_id = (select auth.uid())
    )
  );

alter policy table_logs_owner_select on public.table_logs
  using (
    campaign_id in (select id from public.campaigns where owner_id = (select auth.uid()))
    and (
      visibility <> 'private'
      or created_by_user_id = (select auth.uid())
      or recipient_user_id = (select auth.uid())
    )
  );

alter policy table_logs_owner_insert on public.table_logs
  with check (
    campaign_id in (select id from public.campaigns where owner_id = (select auth.uid()))
    and (recipient_user_id is null or is_campaign_member(campaign_id, recipient_user_id))
  );

create or replace function public.enviar_sussurro(
  p_campaign_id uuid,
  p_destinatario uuid,
  p_payload jsonb
) returns public.table_logs
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text;
  v_row public.table_logs;
begin
  if v_uid is null then
    raise exception 'É necessário estar autenticado para sussurrar.' using errcode = 'insufficient_privilege';
  end if;

  if not is_campaign_member(p_campaign_id) then
    raise exception 'Você não é membro desta campanha.' using errcode = 'insufficient_privilege';
  end if;

  if p_destinatario is null or p_destinatario = v_uid then
    raise exception 'Escolha outra pessoa da mesa.' using errcode = '22023';
  end if;

  if not is_campaign_member(p_campaign_id, p_destinatario) then
    raise exception 'Essa pessoa não está nesta mesa.' using errcode = 'insufficient_privilege';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Payload de sussurro inválido.' using errcode = '22023';
  end if;

  v_texto := btrim(coalesce(p_payload->>'text', ''));
  if v_texto = '' then
    raise exception 'Sussurro vazio.' using errcode = '22023';
  end if;
  if length(v_texto) > 2000 then
    raise exception 'Sussurro longo demais.' using errcode = '22023';
  end if;

  insert into public.table_logs (campaign_id, type, visibility, payload, created_by_user_id, recipient_user_id)
  values (p_campaign_id, 'chat', 'private', p_payload, v_uid, p_destinatario)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.enviar_sussurro(uuid, uuid, jsonb) from public, anon;
grant execute on function public.enviar_sussurro(uuid, uuid, jsonb) to authenticated;

commit;

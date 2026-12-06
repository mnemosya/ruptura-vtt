-- Organizador, Parte 7: a aba Arquivo do jogador.
--
-- O jogador lê as páginas Públicas pela política de sempre
-- (narrativa_select). Esta migration só guarda o que cada conta já leu,
-- para as marcas Novo (nunca aberta) e Mudou (editada desde a leitura).
-- A cópia dos blocos lidos deixa a tela marcar os parágrafos alterados.
begin;

create table if not exists public.campaign_narrative_leituras (
  entry_id    uuid not null references public.campaign_narrative_entries(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid not null,
  versao      integer not null,
  blocos      jsonb,
  lida_em     timestamptz not null default now(),
  primary key (entry_id, user_id)
);
create index if not exists campaign_narrative_leituras_conta_idx
  on public.campaign_narrative_leituras (campaign_id, user_id);

alter table public.campaign_narrative_leituras enable row level security;

drop policy if exists narrativa_leituras_dono on public.campaign_narrative_leituras;
create policy narrativa_leituras_dono on public.campaign_narrative_leituras
  for select to authenticated using (user_id = auth.uid());

grant select on public.campaign_narrative_leituras to authenticated;

-- Marca como lida a versão atual e devolve a leitura anterior (versão e
-- blocos), para a tela mostrar o que mudou. Só quem pode ler a página.
create or replace function public.narrativa_marcar_lida(p_entry uuid)
returns table (versao_antes integer, blocos_antes jsonb)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare e record; v_antes integer; b_antes jsonb;
begin
  if not public.narrativa_pode_ver(p_entry) then
    raise exception 'Página não encontrada.' using errcode = '42501';
  end if;
  select id, campaign_id, versao, blocos into e from public.campaign_narrative_entries where id = p_entry;
  select l.versao, l.blocos into v_antes, b_antes from public.campaign_narrative_leituras l
   where l.entry_id = p_entry and l.user_id = auth.uid();
  insert into public.campaign_narrative_leituras (entry_id, user_id, campaign_id, versao, blocos, lida_em)
  values (e.id, auth.uid(), e.campaign_id, e.versao, e.blocos, now())
  on conflict (entry_id, user_id) do update set versao = excluded.versao, blocos = excluded.blocos, lida_em = now();
  return query select v_antes, b_antes;
end $$;
revoke all on function public.narrativa_marcar_lida(uuid) from public, anon;
grant execute on function public.narrativa_marcar_lida(uuid) to authenticated;

commit;

-- Organizador da campanha — páginas (PRD_ORGANIZADOR_DA_CAMPANHA, Partes 1.2 e 6).
--
-- O CONT-02/03 era um cadastro: estado rascunho/publicado/arquivado,
-- etiquetas e título obrigatório. O Organizador novo é um caderno:
--
--   * VISIBILIDADE é configuração da página: Privada (só o narrador) ou
--     Pública. Pública sem ninguém na lista de exceções = a mesa toda;
--     com lista = só quem está nela (tabela de 0142, sem mudança).
--   * LIXEIRA no lugar de "arquivado": excluir marca `excluida_em`; a
--     página some de vez 30 dias depois (pg_cron). Quem foi excluída
--     junto com a página de fora guarda `excluida_com`, para voltar junto.
--   * PÁGINA DENTRO DE PÁGINA em Lugares e Anotações, até 3 níveis.
--   * FIXAR no topo da lista e ORDEM da lista guardada por menu.
--   * Sem etiquetas e sem título obrigatório ("Sem título" é exibição).
--   * `blocos` guarda o documento do editor (Parte 2); `corpo` continua
--     como texto puro, para a busca.
--   * `versao` sobe a cada gravação: salvar com versão velha é o
--     conflito entre duas abas (Parte 2, 3.7).
--
-- O banco não tem usuários reais: as 10 entradas existentes viram
-- Privadas (eram rascunho).
begin;

create extension if not exists unaccent with schema extensions;

-- ── Colunas novas ───────────────────────────────────────────────────
alter table public.campaign_narrative_entries
  add column if not exists publica      boolean not null default false,
  add column if not exists blocos       jsonb,
  add column if not exists parent_id    uuid,
  add column if not exists fixada_em    timestamptz,
  add column if not exists excluida_em  timestamptz,
  add column if not exists excluida_com uuid,
  add column if not exists versao       integer not null default 1;

update public.campaign_narrative_entries set publica = (estado = 'publicado');

alter table public.campaign_narrative_entries
  add constraint narrativa_parent_fk foreign key (parent_id, campaign_id)
    references public.campaign_narrative_entries(id, campaign_id) on delete cascade,
  add constraint narrativa_parent_nao_e_ela check (parent_id is distinct from id),
  add constraint narrativa_excluida_com_tem_data check (excluida_com is null or excluida_em is not null);
create index if not exists campaign_narrative_entries_parent_idx
  on public.campaign_narrative_entries (parent_id) where parent_id is not null;

-- ── O que sai: estado, arquivamento, etiquetas, título obrigatório ──
drop policy if exists narrativa_select on public.campaign_narrative_entries;
alter table public.campaign_narrative_entries
  drop constraint if exists narrativa_arquivado_tem_data,
  drop constraint if exists narrativa_titulo_obrigatorio;
drop index if exists public.campaign_narrative_entries_campanha_idx;
drop index if exists public.campaign_narrative_entries_etiquetas_idx;
drop index if exists public.campaign_narrative_entries_busca_idx;
drop function if exists public.narrativa_pode_ver_valores(uuid, narrativa_estado, uuid);
alter table public.campaign_narrative_entries
  drop column if exists estado,
  drop column if exists arquivado_em,
  drop column if exists etiquetas;
drop type if exists narrativa_estado;

create index campaign_narrative_entries_lista_idx
  on public.campaign_narrative_entries (campaign_id, tipo, atualizado_em desc)
  where excluida_em is null;
create index campaign_narrative_entries_lixeira_idx
  on public.campaign_narrative_entries (campaign_id, excluida_em)
  where excluida_em is not null;

-- ── Quem vê: uma pergunta, uma função (mesma regra de 0142/0145) ────
create function public.narrativa_pode_ver_valores(
  p_campaign_id uuid, p_publica boolean, p_excluida_em timestamptz, p_entry_id uuid
) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_campaign_owner(p_campaign_id)          -- narrador vê tudo, inclusive a lixeira
    or (
      p_publica and p_excluida_em is null
      and public.is_campaign_member(p_campaign_id)
      and (
        not exists (select 1 from public.campaign_narrative_visibility v where v.entry_id = p_entry_id)
        or exists (select 1 from public.campaign_narrative_visibility v
                   where v.entry_id = p_entry_id and v.user_id = auth.uid())
      )
    );
$$;
revoke all on function public.narrativa_pode_ver_valores(uuid, boolean, timestamptz, uuid) from public, anon;
grant execute on function public.narrativa_pode_ver_valores(uuid, boolean, timestamptz, uuid) to authenticated;

create or replace function public.narrativa_pode_ver(p_entry uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select public.narrativa_pode_ver_valores(e.campaign_id, e.publica, e.excluida_em, e.id)
    from public.campaign_narrative_entries e where e.id = p_entry
  ), false);
$$;

create policy narrativa_select on public.campaign_narrative_entries
  for select to authenticated
  using (public.narrativa_pode_ver_valores(campaign_id, publica, excluida_em, id));

-- ── Registro automático da sessão (0146): nasce Privada ─────────────
create or replace function public.garantir_entrada_de_sessao(p_session_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.campaign_online_sessions%rowtype;
  existente uuid;
begin
  select * into s from public.campaign_online_sessions where id = p_session_id;
  if not found then return null; end if;
  select id into existente from public.campaign_narrative_entries where online_session_id = p_session_id;
  if existente is not null then return existente; end if;
  insert into public.campaign_narrative_entries
    (campaign_id, tipo, titulo, publica, acontecida_em, online_session_id, criado_por)
  values (s.campaign_id, 'sessao', null, false, s.started_at, p_session_id, s.started_by)
  on conflict (online_session_id) where online_session_id is not null do nothing
  returning id into existente;
  if existente is null then
    select id into existente from public.campaign_narrative_entries where online_session_id = p_session_id;
  end if;
  return existente;
end;
$$;
revoke all on function public.garantir_entrada_de_sessao(uuid) from public, anon, authenticated;

-- O título automático "Sessão de DD/MM/AAAA" sai: a sessão é numerada
-- na lista (Parte 1, 2.5) e o título fica livre para o narrador.
update public.campaign_narrative_entries
  set titulo = null
  where tipo = 'sessao' and titulo like 'Sessão de __/__/____';

-- ── Página dentro de página: só Lugares e Anotações, mesmo menu, ────
--    até 3 níveis, sem ciclo.
create function public.narrativa_checa_arvore() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  pai public.campaign_narrative_entries%rowtype;
  nivel_pai integer := 0;
  altura integer;
  cursor_id uuid;
begin
  if new.parent_id is null then return new; end if;
  if new.tipo not in ('lugar', 'anotacao') then
    raise exception 'Só Lugares e Anotações têm páginas dentro de páginas.' using errcode = '23514';
  end if;
  select * into pai from public.campaign_narrative_entries where id = new.parent_id;
  if pai.tipo is distinct from new.tipo then
    raise exception 'A página de fora precisa ser do mesmo menu.' using errcode = '23514';
  end if;
  -- Nível da página de fora (1 = raiz) e ciclo.
  cursor_id := new.parent_id;
  while cursor_id is not null loop
    if cursor_id = new.id then
      raise exception 'Uma página não pode ficar dentro dela mesma.' using errcode = '23514';
    end if;
    nivel_pai := nivel_pai + 1;
    select parent_id into cursor_id from public.campaign_narrative_entries where id = cursor_id;
  end loop;
  -- Altura da subárvore que está sendo movida (1 = só ela).
  with recursive sub(id, h) as (
    select new.id, 1
    union all
    select e.id, sub.h + 1 from public.campaign_narrative_entries e join sub on e.parent_id = sub.id
  )
  select max(h) into altura from sub;
  if nivel_pai + altura > 3 then
    raise exception 'Até 3 níveis de páginas dentro de páginas.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger narrativa_arvore_trg before insert or update of parent_id, tipo
  on public.campaign_narrative_entries
  for each row execute function public.narrativa_checa_arvore();

-- `atualizado_em` e `versao` no servidor. Fixar, excluir e restaurar
-- não contam como edição: não mexem na ordem "editada por último".
create or replace function public.narrativa_touch() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.titulo is distinct from old.titulo or new.corpo is distinct from old.corpo
     or new.blocos is distinct from old.blocos then
    new.atualizado_em := clock_timestamp();
    new.versao := old.versao + 1;
  end if;
  return new;
end;
$$;

-- ── Lixeira ─────────────────────────────────────────────────────────
-- Excluir leva as de dentro junto, marcadas com a página de onde a
-- exclusão partiu. Restaurar devolve esse grupo inteiro.
create function public.narrativa_excluir(p_entry uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare camp uuid; agora timestamptz := clock_timestamp();
begin
  select campaign_id into camp from public.campaign_narrative_entries
    where id = p_entry and excluida_em is null for update;
  if not found or not public.is_campaign_owner(camp) then
    raise exception 'Só o narrador exclui páginas.' using errcode = '42501';
  end if;
  with recursive sub(id) as (
    select e.id from public.campaign_narrative_entries e where e.parent_id = p_entry and e.excluida_em is null
    union all
    select e.id from public.campaign_narrative_entries e join sub on e.parent_id = sub.id where e.excluida_em is null
  )
  update public.campaign_narrative_entries set excluida_em = agora, excluida_com = p_entry, fixada_em = null
    where id in (select id from sub);
  update public.campaign_narrative_entries set excluida_em = agora, excluida_com = null, fixada_em = null
    where id = p_entry;
end;
$$;

create function public.narrativa_restaurar(p_entry uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.campaign_narrative_entries%rowtype;
begin
  select * into e from public.campaign_narrative_entries where id = p_entry for update;
  if not found or not public.is_campaign_owner(e.campaign_id) then
    raise exception 'Só o narrador restaura páginas.' using errcode = '42501';
  end if;
  if e.excluida_em is null then return; end if;
  -- Volta para dentro da página de fora só se ela ainda existir.
  if e.parent_id is not null and exists (
    select 1 from public.campaign_narrative_entries p where p.id = e.parent_id and p.excluida_em is not null
  ) then
    update public.campaign_narrative_entries set parent_id = null where id = p_entry;
  end if;
  update public.campaign_narrative_entries set excluida_em = null, excluida_com = null
    where id = p_entry or excluida_com = p_entry;
end;
$$;

create function public.narrativa_purgar_lixeira()
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.campaign_narrative_entries
    where excluida_em is not null and excluida_com is null
      and excluida_em < clock_timestamp() - interval '30 days';
$$;
revoke all on function public.narrativa_excluir(uuid), public.narrativa_restaurar(uuid) from public, anon;
grant execute on function public.narrativa_excluir(uuid), public.narrativa_restaurar(uuid) to authenticated;
revoke all on function public.narrativa_purgar_lixeira() from public, anon, authenticated;
select cron.schedule('ruptura-organizador-lixeira', '17 4 * * *', 'select public.narrativa_purgar_lixeira()');

-- ── Visibilidade: Privada/Pública e a lista, numa transação só ──────
create function public.narrativa_definir_visibilidade(p_entry uuid, p_publica boolean, p_user_ids uuid[])
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare camp uuid;
begin
  select campaign_id into camp from public.campaign_narrative_entries where id = p_entry for update;
  if not found or not public.is_campaign_owner(camp) then
    raise exception 'Só o narrador altera a visibilidade.' using errcode = '42501';
  end if;
  update public.campaign_narrative_entries set publica = coalesce(p_publica, false) where id = p_entry;
  perform public.set_narrative_visibility(p_entry, case when p_publica then p_user_ids else null end);
end;
$$;
revoke all on function public.narrativa_definir_visibilidade(uuid, boolean, uuid[]) from public, anon;
grant execute on function public.narrativa_definir_visibilidade(uuid, boolean, uuid[]) to authenticated;

-- ── Busca: título e texto, sem diferenciar acento nem maiúscula ─────
create function public.narrativa_normaliza(t text) returns text
language sql immutable parallel safe set search_path = public, extensions, pg_temp as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')));
$$;

create function public.narrativa_buscar(p_campaign_id uuid, p_termo text, p_tipo narrativa_tipo default null)
returns setof public.campaign_narrative_entries
language sql stable security invoker set search_path = public, pg_temp as $$
  select e.* from public.campaign_narrative_entries e
  where e.campaign_id = p_campaign_id and e.excluida_em is null
    and (p_tipo is null or e.tipo = p_tipo)
    and public.narrativa_normaliza(coalesce(e.titulo, '') || ' ' || coalesce(e.corpo, ''))
        like '%' || public.narrativa_normaliza(p_termo) || '%'
  order by e.atualizado_em desc
  limit 60;
$$;
revoke all on function public.narrativa_buscar(uuid, text, narrativa_tipo) from public, anon;
grant execute on function public.narrativa_buscar(uuid, text, narrativa_tipo) to authenticated;

-- ── Ordem da lista, por menu e por pessoa ───────────────────────────
create table if not exists public.campaign_narrative_prefs (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  tipo        narrativa_tipo not null,
  ordem       text not null default 'recentes' check (ordem in ('recentes', 'az')),
  primary key (campaign_id, user_id, tipo)
);
alter table public.campaign_narrative_prefs enable row level security;
revoke all on public.campaign_narrative_prefs from public, anon;
grant select, insert, update, delete on public.campaign_narrative_prefs to authenticated;
create policy narrativa_prefs_dono on public.campaign_narrative_prefs
  for all to authenticated
  using (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id))
  with check (user_id = (select auth.uid()) and public.is_campaign_member(campaign_id));

commit;

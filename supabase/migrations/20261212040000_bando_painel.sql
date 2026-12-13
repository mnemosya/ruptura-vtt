-- Bando (aba do painel, prancheta F-Bando-P3-Navegavel).
--
-- Três peças, todas por campanha:
--   · campaign_bandos          — a faixa: nome, Cobalto, Alerta e caixa.
--   · campaign_bando_itens     — o inventário do bando. Um item pego por
--     alguém CONTINUA aqui (é do bando) com `character_id` de quem carrega;
--     a instância viva fica na ficha, marcada com `bandoId` = id da linha.
--   · campaign_bando_entradas  — o caderno: páginas com o documento do
--     editor de blocos (o mesmo do Organizador), editáveis pela mesa toda.
--
-- Nome e caixa: qualquer integrante. Cobalto e Alerta: só o narrador.
-- Entre ficha e bando, tudo passa por RPC: as duas pontas mudam na mesma
-- transação, conferindo o snapshot da ficha que o cliente leu.

create table if not exists public.campaign_bandos (
  campaign_id uuid primary key references public.campaigns(id) on delete cascade,
  nome text not null default '',
  cobalto integer not null default 0 check (cobalto >= 0),
  alerta integer not null default 0 check (alerta between 0 and 3),
  caixa integer not null default 0 check (caixa >= 0),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.campaign_bando_itens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  payload jsonb not null,
  character_id uuid references public.characters(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists campaign_bando_itens_campanha on public.campaign_bando_itens (campaign_id, criado_em);

create table if not exists public.campaign_bando_entradas (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  parent_id uuid references public.campaign_bando_entradas(id) on delete cascade,
  titulo text not null default '',
  blocos jsonb,
  corpo text not null default '',
  fixada_em timestamptz,
  criado_por uuid not null default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_por uuid,
  atualizado_em timestamptz not null default now(),
  excluida_em timestamptz,
  versao integer not null default 1
);
create index if not exists campaign_bando_entradas_campanha on public.campaign_bando_entradas (campaign_id, criado_em desc);

alter table public.campaign_bandos enable row level security;
alter table public.campaign_bando_itens enable row level security;
alter table public.campaign_bando_entradas enable row level security;

drop policy if exists campaign_bandos_ver on public.campaign_bandos;
create policy campaign_bandos_ver on public.campaign_bandos
  for select to authenticated using (public.is_campaign_member(campaign_id, (select auth.uid())));

drop policy if exists campaign_bando_itens_ver on public.campaign_bando_itens;
create policy campaign_bando_itens_ver on public.campaign_bando_itens
  for select to authenticated using (public.is_campaign_member(campaign_id, (select auth.uid())));

drop policy if exists campaign_bando_entradas_ver on public.campaign_bando_entradas;
create policy campaign_bando_entradas_ver on public.campaign_bando_entradas
  for select to authenticated using (public.is_campaign_member(campaign_id, (select auth.uid())));
drop policy if exists campaign_bando_entradas_criar on public.campaign_bando_entradas;
create policy campaign_bando_entradas_criar on public.campaign_bando_entradas
  for insert to authenticated with check (
    public.is_campaign_member(campaign_id, (select auth.uid())) and criado_por = (select auth.uid())
  );
drop policy if exists campaign_bando_entradas_editar on public.campaign_bando_entradas;
create policy campaign_bando_entradas_editar on public.campaign_bando_entradas
  for update to authenticated
  using (public.is_campaign_member(campaign_id, (select auth.uid())))
  with check (public.is_campaign_member(campaign_id, (select auth.uid())));
drop policy if exists campaign_bando_entradas_apagar on public.campaign_bando_entradas;
create policy campaign_bando_entradas_apagar on public.campaign_bando_entradas
  for delete to authenticated using (
    public.is_campaign_member(campaign_id, (select auth.uid())) and excluida_em is not null
  );

grant select on public.campaign_bandos, public.campaign_bando_itens to authenticated;
grant select, insert, update, delete on public.campaign_bando_entradas to authenticated;

-- Quem editou e quando: carimbado pelo banco, não pelo cliente.
create or replace function public.bando_entrada_carimbo()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    new.campaign_id := old.campaign_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    if new.blocos is distinct from old.blocos or new.titulo is distinct from old.titulo then
      new.versao := old.versao + 1;
      new.atualizado_por := auth.uid();
      new.atualizado_em := now();
    end if;
  else
    new.atualizado_por := auth.uid();
    new.atualizado_em := now();
  end if;
  return new;
end;
$$;
drop trigger if exists bando_entrada_carimbo on public.campaign_bando_entradas;
create trigger bando_entrada_carimbo before insert or update on public.campaign_bando_entradas
  for each row execute function public.bando_entrada_carimbo();

-- ── Faixa ────────────────────────────────────────────────────────────

create or replace function public.bando_salvar(
  p_campaign_id uuid,
  p_nome text default null,
  p_caixa integer default null,
  p_cobalto integer default null,
  p_alerta integer default null
)
returns public.campaign_bandos
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.campaign_bandos%rowtype;
begin
  if not public.is_campaign_member(p_campaign_id, (select auth.uid())) then
    raise exception 'not_campaign_member' using errcode = '42501';
  end if;
  if (p_cobalto is not null or p_alerta is not null)
     and not public.is_campaign_owner(p_campaign_id, (select auth.uid())) then
    raise exception 'Só o narrador muda Cobalto e Alerta.' using errcode = '42501';
  end if;
  insert into public.campaign_bandos (campaign_id) values (p_campaign_id) on conflict do nothing;
  update public.campaign_bandos set
    nome = coalesce(left(trim(p_nome), 80), nome),
    -- `greatest`/`least` ignoram NULL: sem o `case`, campo ausente viraria 0.
    caixa = case when p_caixa is null then caixa else greatest(p_caixa, 0) end,
    cobalto = case when p_cobalto is null then cobalto else greatest(p_cobalto, 0) end,
    alerta = case when p_alerta is null then alerta else least(greatest(p_alerta, 0), 3) end,
    atualizado_em = now()
  where campaign_id = p_campaign_id
  returning * into v_row;
  return v_row;
end;
$$;

-- ── Inventário do bando ─────────────────────────────────────────────

-- Lista com a instância VIVA de quem carrega (cargas gastas, munição) e
-- some com o que foi consumido ou descartado na ficha.
create or replace function public.bando_listar_itens(p_campaign_id uuid)
returns table (id uuid, payload jsonb, character_id uuid, character_name text, criado_em timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
begin
  if not public.is_campaign_member(p_campaign_id, (select auth.uid())) then
    raise exception 'not_campaign_member' using errcode = '42501';
  end if;
  delete from public.campaign_bando_itens b
   where b.campaign_id = p_campaign_id and b.character_id is not null
     and not exists (
       select 1 from public.characters c, jsonb_array_elements(coalesce(c.payload->'inventario', '[]'::jsonb)) as x(item)
        where c.id = b.character_id and x.item->>'bandoId' = b.id::text
     );
  return query
    select b.id,
           coalesce((select x.item from public.characters c, jsonb_array_elements(coalesce(c.payload->'inventario', '[]'::jsonb)) as x(item)
                      where c.id = b.character_id and x.item->>'bandoId' = b.id::text limit 1), b.payload),
           b.character_id,
           (select c.name from public.characters c where c.id = b.character_id),
           b.criado_em
      from public.campaign_bando_itens b
     where b.campaign_id = p_campaign_id
     order by b.criado_em;
end;
$$;

-- Confere que a ficha só mudou no inventário e só na instância `p_instancia_id`.
create or replace function public.bando_conferir_ficha(
  p_expected jsonb, p_next jsonb, p_instancia_id text
) returns void language plpgsql immutable set search_path = public, pg_temp as $$
declare
  v_antes jsonb; v_depois jsonb;
begin
  if (p_next - 'inventario') is distinct from (p_expected - 'inventario') then
    raise exception 'transfer_can_only_change_inventory' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(item order by ord), '[]'::jsonb) into v_antes
    from jsonb_array_elements(coalesce(p_expected->'inventario', '[]'::jsonb)) with ordinality as x(item, ord)
   where item->>'id' is distinct from p_instancia_id;
  select coalesce(jsonb_agg(item order by ord), '[]'::jsonb) into v_depois
    from jsonb_array_elements(coalesce(p_next->'inventario', '[]'::jsonb)) with ordinality as x(item, ord)
   where item->>'id' is distinct from p_instancia_id;
  if v_antes is distinct from v_depois then
    raise exception 'unrelated_inventory_change' using errcode = '22023';
  end if;
end;
$$;

-- Ficha → bando. Instância com `bandoId` de uma linha que este
-- personagem carrega = DEVOLVER (a linha volta a ficar livre, com o
-- estado atual). Sem isso = MANDAR (linha nova).
create or replace function public.bando_receber(
  p_campaign_id uuid, p_character_id uuid,
  p_expected_character jsonb, p_next_character jsonb, p_instancia jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_char public.characters%rowtype;
  v_saved public.characters%rowtype;
  v_row public.campaign_bando_itens%rowtype;
  v_id text := p_instancia->>'id';
  v_limpa jsonb := p_instancia - 'bandoId' - 'estado' - 'encaixeEscolhido' - 'equipadoDefensivo' - 'equipamentoSlot';
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if coalesce(v_id, '') = '' or coalesce(p_instancia->>'itemSlug', '') = '' then
    raise exception 'invalid_transfer' using errcode = '22023';
  end if;
  select * into v_char from public.characters where id = p_character_id and campaign_id = p_campaign_id for update;
  if not found then raise exception 'character_not_found_in_campaign' using errcode = '22023'; end if;
  if not (public.is_campaign_owner(p_campaign_id, (select auth.uid()))
          or public.is_character_controller_for(p_character_id, p_campaign_id, (select auth.uid()))) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  if v_char.payload is distinct from p_expected_character then
    raise exception 'character_changed_retry_transfer' using errcode = '40001';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p_expected_character->'inventario', '[]'::jsonb)) as x(item)
                  where item->>'id' = v_id) then
    raise exception 'item_not_owned_by_character' using errcode = '22023';
  end if;
  perform public.bando_conferir_ficha(p_expected_character, p_next_character, v_id);
  v_limpa := jsonb_set(v_limpa, '{estado}', '"mochila"');

  if coalesce(p_instancia->>'bandoId', '') <> '' then
    select * into v_row from public.campaign_bando_itens
     where id = (p_instancia->>'bandoId')::uuid and campaign_id = p_campaign_id for update;
  end if;
  v_saved := public.update_character_sheet_payload(p_character_id, p_next_character);
  if v_row.id is not null and v_row.character_id = p_character_id then
    update public.campaign_bando_itens set payload = v_limpa, character_id = null, atualizado_em = now() where id = v_row.id;
  else
    insert into public.campaign_bando_itens (campaign_id, payload) values (p_campaign_id, v_limpa) returning * into v_row;
  end if;
  return jsonb_build_object('character', v_saved.payload, 'item_id', v_row.id);
end;
$$;

-- Bando → ficha (pegar / entregar). A linha fica no bando, com quem carrega.
create or replace function public.bando_entregar(
  p_campaign_id uuid, p_item_id uuid, p_character_id uuid,
  p_expected_character jsonb, p_next_character jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_char public.characters%rowtype;
  v_saved public.characters%rowtype;
  v_row public.campaign_bando_itens%rowtype;
  v_nova jsonb;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if not (public.is_campaign_owner(p_campaign_id, (select auth.uid()))
          or public.is_character_controller_for(p_character_id, p_campaign_id, (select auth.uid()))) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;
  select * into v_row from public.campaign_bando_itens where id = p_item_id and campaign_id = p_campaign_id for update;
  if not found then raise exception 'Este item não está mais no bando.' using errcode = '22023'; end if;
  if v_row.character_id is not null then raise exception 'Alguém já está com este item.' using errcode = '40001'; end if;
  select * into v_char from public.characters where id = p_character_id and campaign_id = p_campaign_id for update;
  if not found then raise exception 'character_not_found_in_campaign' using errcode = '22023'; end if;
  if v_char.payload is distinct from p_expected_character then
    raise exception 'character_changed_retry_transfer' using errcode = '40001';
  end if;
  perform public.bando_conferir_ficha(p_expected_character, p_next_character, v_row.payload->>'id');
  select item into v_nova from jsonb_array_elements(coalesce(p_next_character->'inventario', '[]'::jsonb)) as x(item)
   where item->>'id' = v_row.payload->>'id';
  if v_nova is null or v_nova->>'bandoId' is distinct from p_item_id::text
     or v_nova->>'itemSlug' is distinct from v_row.payload->>'itemSlug'
     or (v_nova->>'quantidade')::integer is distinct from (v_row.payload->>'quantidade')::integer
     or exists (select 1 from jsonb_array_elements(coalesce(p_expected_character->'inventario', '[]'::jsonb)) as x(item)
                 where item->>'id' = v_row.payload->>'id') then
    raise exception 'invalid_transfer' using errcode = '22023';
  end if;
  v_saved := public.update_character_sheet_payload(p_character_id, p_next_character);
  update public.campaign_bando_itens set character_id = p_character_id, atualizado_em = now() where id = v_row.id;
  return jsonb_build_object('character', v_saved.payload);
end;
$$;

-- Quantidade de um item livre, ou descartar (p_next = null). Item com
-- alguém é devolvido antes (o cliente faz os dois passos).
create or replace function public.bando_ajustar_item(
  p_campaign_id uuid, p_item_id uuid, p_expected jsonb, p_next jsonb
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_row public.campaign_bando_itens%rowtype;
begin
  if not public.is_campaign_member(p_campaign_id, (select auth.uid())) then
    raise exception 'not_campaign_member' using errcode = '42501';
  end if;
  select * into v_row from public.campaign_bando_itens where id = p_item_id and campaign_id = p_campaign_id for update;
  if not found then raise exception 'Este item não está mais no bando.' using errcode = '22023'; end if;
  if v_row.character_id is not null then raise exception 'Alguém está com este item.' using errcode = '40001'; end if;
  if v_row.payload is distinct from p_expected then raise exception 'crew_item_changed_retry' using errcode = '40001'; end if;
  if p_next is null then
    delete from public.campaign_bando_itens where id = v_row.id;
  else
    if p_next->>'id' is distinct from p_expected->>'id' or p_next->>'itemSlug' is distinct from p_expected->>'itemSlug'
       or coalesce((p_next->>'quantidade')::integer, 0) < 1 then
      raise exception 'invalid_adjust' using errcode = '22023';
    end if;
    update public.campaign_bando_itens set payload = p_next, atualizado_em = now() where id = v_row.id;
  end if;
end;
$$;

revoke all on function public.bando_salvar(uuid, text, integer, integer, integer) from public, anon;
revoke all on function public.bando_listar_itens(uuid) from public, anon;
revoke all on function public.bando_conferir_ficha(jsonb, jsonb, text) from public, anon;
revoke all on function public.bando_receber(uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.bando_entregar(uuid, uuid, uuid, jsonb, jsonb) from public, anon;
revoke all on function public.bando_ajustar_item(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.bando_salvar(uuid, text, integer, integer, integer) to authenticated;
grant execute on function public.bando_listar_itens(uuid) to authenticated;
grant execute on function public.bando_receber(uuid, uuid, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.bando_entregar(uuid, uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.bando_ajustar_item(uuid, uuid, jsonb, jsonb) to authenticated;

do $$
begin
  begin alter publication supabase_realtime add table public.campaign_bandos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.campaign_bando_itens; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.campaign_bando_entradas; exception when duplicate_object then null; end;
end $$;

-- DELETE com filtro por campanha no Realtime precisa da linha inteira.
alter table public.campaign_bando_itens replica identity full;
alter table public.campaign_bando_entradas replica identity full;

-- ── Ficha do bando ──────────────────────────────────────────────────
-- O caderno nasce com a ficha da criação fixada no topo (capítulo 11:
-- Especialidade, Objetivo, Princípio, Contato, Pendência, QG). Só na
-- primeira abertura: se alguém excluir, ela não volta.
create or replace function public.bando_semear_caderno(p_campaign_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rot text;
  v_blocos jsonb := '[]'::jsonb;
begin
  if not public.is_campaign_member(p_campaign_id, (select auth.uid())) then
    raise exception 'not_campaign_member' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('bando_caderno:' || p_campaign_id::text));
  if exists (select 1 from public.campaign_bando_entradas where campaign_id = p_campaign_id) then
    return;
  end if;
  foreach v_rot in array array['Especialidade', 'Objetivo', 'Princípio', 'Contato', 'Pendência', 'QG'] loop
    v_blocos := v_blocos || jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', v_rot || ':', 'marks', jsonb_build_array(jsonb_build_object('type', 'bold'))),
      jsonb_build_object('type', 'text', 'text', ' '))));
  end loop;
  insert into public.campaign_bando_entradas (campaign_id, titulo, blocos, corpo, fixada_em)
  values (p_campaign_id, 'Ficha do bando', jsonb_build_object('type', 'doc', 'content', v_blocos),
    E'Especialidade: \nObjetivo: \nPrincípio: \nContato: \nPendência: \nQG: ', now());
end;
$$;
revoke all on function public.bando_semear_caderno(uuid) from public, anon;
grant execute on function public.bando_semear_caderno(uuid) to authenticated;

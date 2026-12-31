-- Investigação na mesa, o que vem depois do Ponto de Interesse:
--   1. o ponto tirado do mapa fica guardado, para o Desfazer trazer tudo de volta;
--   2. documento (handout) preso ao ponto, que só o narrador vê;
--   3. Desafio de Acesso num ponto, pelas mesmas funções das portas;
--   4. o jogador passa um handout que tem a outro personagem;
--   5. anotação "só minha" no caderno do bando.
begin;

-- ── 1. Tirar do mapa sem perder o que o ponto guarda ─────────────────
alter table public.vtt_pontos add column tirado_em timestamptz;
grant update (tirado_em) on public.vtt_pontos to authenticated;
drop policy vtt_pontos_select on public.vtt_pontos;
create policy vtt_pontos_select on public.vtt_pontos for select to authenticated
  using (public.vtt_pode_ver_cena(scene_id)
    and ((visivel and tirado_em is null) or public.is_campaign_owner(campaign_id)));

-- ── 2. Documento do ponto ────────────────────────────────────────────
create table public.vtt_ponto_documentos (
  ponto_id uuid primary key references public.vtt_pontos(id) on delete cascade,
  entry_id uuid not null references public.campaign_narrative_entries(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade
);
alter table public.vtt_ponto_documentos enable row level security;
revoke all on public.vtt_ponto_documentos from anon, authenticated;
grant select, insert, update, delete on public.vtt_ponto_documentos to authenticated;
-- O jogador não sabe que o ponto guarda um documento.
create policy vtt_ponto_documentos_narrador on public.vtt_ponto_documentos for all to authenticated
  using (public.is_campaign_owner(campaign_id)) with check (public.is_campaign_owner(campaign_id));

-- ── 3. Desafio de Acesso num ponto ───────────────────────────────────
-- A linha passa a ser de uma porta ou de um ponto. As funções recebem o
-- id de um ou de outro; no ponto, "trancado" é o desafio não superado.
alter table public.vtt_access_challenges add column id uuid not null default gen_random_uuid();
alter table public.vtt_access_challenges drop constraint vtt_access_challenges_pkey;
alter table public.vtt_access_challenges add primary key (id);
alter table public.vtt_access_challenges alter column opening_id drop not null;
alter table public.vtt_access_challenges add constraint vtt_access_challenges_opening_key unique (opening_id);
alter table public.vtt_access_challenges add column ponto_id uuid unique references public.vtt_pontos(id) on delete cascade;
alter table public.vtt_access_challenges add constraint vtt_access_challenges_alvo check (num_nonnulls(opening_id, ponto_id) = 1);

create or replace function public.vtt_desafio_visto(d public.vtt_access_challenges, p_narrador boolean) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', coalesce(d.opening_id, d.ponto_id),
    'mecanica', d.mecanica,
    'dados', to_jsonb(d.dados),
    'leitura', d.leitura,
    'toleranciaMax', d.tolerancia_max,
    'tolerancia', d.tolerancia,
    'superado', d.superado,
    'acoes', d.acoes,
    'revision', d.revision,
    'presa', d.tolerancia = 0 and d.contramedida in ('emperrar', 'bloquear'),
    'contramedida', case when p_narrador or d.contramedida_visivel or d.tolerancia = 0 then d.contramedida_texto end,
    'reveladas', (select jsonb_agg(case when i = any(d.reveladas) then d.codigo[i] else 0 end order by i)
                    from generate_subscripts(d.codigo, 1) i),
    'riscos', to_jsonb(d.riscos),
    'leituras', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'v', l.x -> 'v', 'op', l.x -> 'op', 'f', l.x -> 'f',
          'n', (select count(*) from generate_subscripts(d.codigo, 1) i where (l.x -> 'v' ->> (i - 1))::int = d.codigo[i]),
          'd', case when p_narrador or d.leitura = 'direcional' then (
            select jsonb_agg(case
                when (l.x -> 'v' ->> (i - 1))::int = d.codigo[i] then 'correto'
                when (l.x -> 'v' ->> (i - 1))::int < d.codigo[i] then 'aumentar'
                else 'diminuir' end order by i)
              from generate_subscripts(d.codigo, 1) i) end
        )) order by l.ordem)
        from jsonb_array_elements(d.leituras) with ordinality l(x, ordem)), '[]'::jsonb),
    'narrador', case when p_narrador then jsonb_build_object(
      'modelo', d.modelo, 'codigo', to_jsonb(d.codigo), 'contramedida', d.contramedida,
      'visivel', d.contramedida_visivel, 'marcadorId', d.marcador_id) end
  )
$$;

create or replace function public.vtt_ler_desafios(p_scene_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_narrador boolean;
begin
  if not public.vtt_pode_ver_cena(p_scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  select public.is_campaign_owner(s.campaign_id, auth.uid()) into v_narrador from public.vtt_scenes s where s.id = p_scene_id;
  return coalesce((
    select jsonb_agg(public.vtt_desafio_visto(d, v_narrador))
      from public.vtt_access_challenges d
      left join public.vtt_wall_openings a on a.id = d.opening_id
      left join public.vtt_pontos p on p.id = d.ponto_id
     where d.scene_id = p_scene_id
       and (v_narrador or a.estado <> 'secreta' or (p.visivel and p.tirado_em is null))
  ), '[]'::jsonb);
end $$;

-- O estado que as telas de porta esperam, dito por um ponto.
create function public.vtt_estado_do_ponto(d public.vtt_access_challenges) returns text
language sql immutable as $$ select case when d.id is null or d.superado then 'fechada' else 'trancada' end $$;

create or replace function public.vtt_gravar_desafio(
  p_abertura_id uuid, p_desafio jsonb, p_estado text default null, p_revision integer default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_p public.vtt_pontos;
  d public.vtt_access_challenges;
  v_havia boolean;
  v_scene uuid; v_campaign uuid;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null then
    select * into v_p from public.vtt_pontos where id = p_abertura_id for update;
    if v_p.id is null then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
    v_scene := v_p.scene_id; v_campaign := v_p.campaign_id;
  else
    if v_ab.tipo <> 'porta' then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
    v_scene := v_ab.scene_id; v_campaign := v_ab.campaign_id;
  end if;
  if not public.is_campaign_owner(v_campaign, auth.uid()) or not public.vtt_pode_interagir_cena(v_scene) then
    raise exception 'Só o narrador prepara o desafio.' using errcode = '42501';
  end if;
  if p_estado is not null and p_estado not in ('aberta', 'fechada', 'trancada', 'secreta') then
    raise exception 'Estado de porta inválido.' using errcode = 'invalid_parameter_value';
  end if;
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id or ponto_id = p_abertura_id for update;
  v_havia := found;
  if p_revision is not null and coalesce(d.revision, 0) <> p_revision then
    raise exception 'O desafio mudou em outra sessão.' using errcode = 'serialization_failure';
  end if;

  if v_ab.id is not null and p_estado is not null and p_estado <> v_ab.estado then
    update public.vtt_wall_openings set estado = p_estado where id = p_abertura_id returning * into v_ab;
    select * into d from public.vtt_access_challenges where opening_id = p_abertura_id;
  end if;

  if p_desafio is null or jsonb_typeof(p_desafio) = 'null' then
    delete from public.vtt_access_challenges where opening_id = p_abertura_id or ponto_id = p_abertura_id;
    return jsonb_build_object('desafio', null, 'estado', coalesce(v_ab.estado, 'fechada'), 'revision', coalesce(v_ab.revision, 0));
  end if;

  d.opening_id := v_ab.id; d.ponto_id := v_p.id; d.scene_id := v_scene; d.campaign_id := v_campaign;
  d.modelo := coalesce(p_desafio ->> 'modelo', d.modelo, '');
  d.mecanica := coalesce((p_desafio ->> 'mecanica')::boolean, d.mecanica);
  if p_desafio ? 'dados' then
    d.dados := array(select x::smallint from jsonb_array_elements_text(p_desafio -> 'dados') with ordinality t(x, o) order by o);
  end if;
  if p_desafio ? 'codigo' then
    d.codigo := array(select x::smallint from jsonb_array_elements_text(p_desafio -> 'codigo') with ordinality t(x, o) order by o);
  end if;
  d.leitura := coalesce(p_desafio ->> 'leitura', d.leitura);
  d.tolerancia_max := coalesce((p_desafio ->> 'toleranciaMax')::smallint, d.tolerancia_max);
  d.tolerancia := coalesce((p_desafio ->> 'tolerancia')::smallint, least(d.tolerancia, d.tolerancia_max), d.tolerancia_max);
  d.contramedida := coalesce(p_desafio ->> 'contramedida', d.contramedida);
  d.contramedida_texto := coalesce(p_desafio ->> 'contramedidaTexto', d.contramedida_texto, '');
  d.contramedida_visivel := coalesce((p_desafio ->> 'visivel')::boolean, d.contramedida_visivel, false);
  d.leituras := coalesce(p_desafio -> 'leituras', d.leituras, '[]'::jsonb);
  d.acoes := coalesce(p_desafio -> 'acoes', d.acoes, '{}'::jsonb);
  if p_desafio ? 'reveladas' then
    d.reveladas := array(select x::smallint from jsonb_array_elements_text(p_desafio -> 'reveladas') t(x));
  end if;
  if p_desafio ? 'riscos' then
    d.riscos := array(select left(x, 8) from jsonb_array_elements_text(p_desafio -> 'riscos') t(x));
  end if;
  if p_desafio ? 'marcadorId' then d.marcador_id := (p_desafio ->> 'marcadorId')::uuid; end if;
  d.superado := coalesce((p_desafio ->> 'superado')::boolean, d.superado, false);

  -- No ponto não há porta para trancar: o pedido de estado vira o próprio desafio.
  if v_p.id is not null and p_estado = 'trancada' and d.superado then
    d.superado := false; d.tolerancia := d.tolerancia_max; d.leituras := '[]'::jsonb; d.acoes := '{}'::jsonb;
    d.reveladas := '{}'; d.riscos := '{}';
  elsif v_p.id is not null and p_estado in ('aberta', 'fechada') then
    d.superado := true; d.acoes := '{}'::jsonb;
  end if;

  if v_havia then
    update public.vtt_access_challenges set
      modelo = d.modelo, mecanica = d.mecanica, dados = d.dados, codigo = d.codigo, leitura = d.leitura,
      tolerancia_max = d.tolerancia_max, tolerancia = d.tolerancia, contramedida = d.contramedida,
      contramedida_texto = d.contramedida_texto, contramedida_visivel = d.contramedida_visivel,
      leituras = d.leituras, acoes = d.acoes, reveladas = d.reveladas, riscos = d.riscos,
      marcador_id = d.marcador_id, superado = d.superado
     where id = d.id returning * into d;
  else
    insert into public.vtt_access_challenges (
      opening_id, ponto_id, scene_id, campaign_id, modelo, mecanica, dados, codigo, leitura, tolerancia_max, tolerancia,
      contramedida, contramedida_texto, contramedida_visivel, leituras, acoes, reveladas, riscos, marcador_id, superado
    ) values (
      d.opening_id, d.ponto_id, d.scene_id, d.campaign_id, d.modelo, d.mecanica, d.dados, d.codigo, d.leitura, d.tolerancia_max, d.tolerancia,
      d.contramedida, d.contramedida_texto, d.contramedida_visivel, d.leituras, d.acoes,
      coalesce(d.reveladas, '{}'), coalesce(d.riscos, '{}'), d.marcador_id, d.superado
    ) returning * into d;
  end if;
  return jsonb_build_object('desafio', public.vtt_desafio_visto(d, true),
    'estado', case when v_p.id is not null then public.vtt_estado_do_ponto(d) else v_ab.estado end,
    'revision', coalesce(v_ab.revision, 0));
end $$;

-- O token está na cena do ponto, é de quem pede e fica a até 2 m dele.
create function public.vtt_operador_do_ponto(p_ponto public.vtt_pontos, p_token_id uuid) returns public.vtt_tokens
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_t public.vtt_tokens; v_narrador boolean;
begin
  if not public.vtt_pode_interagir_cena(p_ponto.scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  select * into v_t from public.vtt_tokens where id = p_token_id and scene_id = p_ponto.scene_id;
  if v_t.id is null or not public.can_move_vtt_token(v_t.id, auth.uid()) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  v_narrador := public.is_campaign_owner(p_ponto.campaign_id, auth.uid());
  if v_narrador then return v_t; end if;
  if not p_ponto.visivel or p_ponto.tirado_em is not null then
    raise exception 'Ponto não encontrado.' using errcode = 'no_data_found';
  end if;
  if sqrt(power(sqrt(3) * ((v_t.q + v_t.offset_q) + (v_t.r + v_t.offset_r) / 2.0) - sqrt(3) * (p_ponto.q + p_ponto.r / 2.0), 2)
        + power(1.5 * (v_t.r + v_t.offset_r) - 1.5 * p_ponto.r, 2)) / sqrt(3) > 2 then
    raise exception 'O ponto está fora do alcance.' using errcode = '42501';
  end if;
  return v_t;
end $$;
revoke all on function public.vtt_operador_do_ponto(public.vtt_pontos, uuid) from public, anon, authenticated;

create or replace function public.vtt_tentar_acesso(
  p_abertura_id uuid, p_token_id uuid, p_combinacao integer[], p_max integer
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_p public.vtt_pontos;
  v_t public.vtt_tokens;
  d public.vtt_access_challenges;
  v_acao jsonb; v_nova boolean; v_feitas integer; v_max integer; v_antes integer; v_l jsonb;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null then
    select * into v_p from public.vtt_pontos where id = p_abertura_id for update;
    if v_p.id is null then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
    v_t := public.vtt_operador_do_ponto(v_p, p_token_id);
  else
    v_t := public.vtt_operador_da_porta(v_ab, p_token_id);
  end if;
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id or ponto_id = p_abertura_id for update;
  if d.id is null then raise exception 'Não há desafio aqui.' using errcode = 'no_data_found'; end if;
  if d.superado or (v_ab.id is not null and v_ab.estado <> 'trancada') then
    raise exception 'Já está destrancado.' using errcode = 'check_violation';
  end if;
  if d.tolerancia = 0 and d.contramedida in ('emperrar', 'bloquear') then
    raise exception 'A Contramedida impede novas tentativas.' using errcode = 'check_violation';
  end if;
  if p_combinacao is null or cardinality(p_combinacao) <> cardinality(d.dados)
     or exists (select 1 from generate_subscripts(d.dados, 1) i
                 where p_combinacao[i] is null or p_combinacao[i] < 1 or p_combinacao[i] > d.dados[i]) then
    raise exception 'Combinação inválida.' using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from jsonb_array_elements(d.leituras) l where l -> 'v' = to_jsonb(p_combinacao)) then
    raise exception 'Combinação já tentada.' using errcode = 'check_violation';
  end if;

  v_acao := d.acoes -> (v_t.id::text);
  v_nova := v_acao is null;
  v_max := case when v_nova then least(6, greatest(1, coalesce(p_max, 1))) else (v_acao ->> 'max')::int end;
  v_feitas := coalesce((v_acao ->> 'feitas')::int, 0) + 1;
  v_antes := d.tolerancia;
  v_l := jsonb_build_object('v', to_jsonb(p_combinacao),
    'op', jsonb_build_object('id', v_t.id, 'nome', v_t.nome, 'sigla', v_t.sigla));

  if p_combinacao = d.codigo::integer[] then
    update public.vtt_access_challenges set superado = true, acoes = '{}', leituras = leituras || jsonb_build_array(v_l)
     where id = d.id returning * into d;
    if v_ab.id is not null then
      update public.vtt_wall_openings set estado = 'fechada' where id = p_abertura_id returning * into v_ab;
    end if;
  elsif v_feitas >= v_max then
    v_l := v_l || jsonb_build_object('f', jsonb_build_object('antes', v_antes, 'depois', greatest(0, v_antes - 1)));
    update public.vtt_access_challenges set tolerancia = greatest(0, v_antes - 1), acoes = acoes - v_t.id::text,
           leituras = leituras || jsonb_build_array(v_l)
     where id = d.id returning * into d;
  else
    update public.vtt_access_challenges set leituras = leituras || jsonb_build_array(v_l),
           acoes = acoes || jsonb_build_object(v_t.id::text, jsonb_build_object('feitas', v_feitas, 'max', v_max))
     where id = d.id returning * into d;
  end if;
  return jsonb_build_object('nova', v_nova,
    'estado', case when v_p.id is not null then public.vtt_estado_do_ponto(d) else v_ab.estado end,
    'revision', coalesce(v_ab.revision, 0),
    'desafio', public.vtt_desafio_visto(d, public.is_campaign_owner(d.campaign_id, auth.uid())));
end $$;

create or replace function public.vtt_encerrar_acesso(p_abertura_id uuid, p_token_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_p public.vtt_pontos;
  d public.vtt_access_challenges;
  v_i integer;
  v_scene uuid;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null then
    select * into v_p from public.vtt_pontos where id = p_abertura_id for update;
    if v_p.id is null then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
  end if;
  v_scene := coalesce(v_ab.scene_id, v_p.scene_id);
  if not public.vtt_pode_interagir_cena(v_scene) or not public.can_move_vtt_token(p_token_id, auth.uid()) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id or ponto_id = p_abertura_id for update;
  if d.id is null or d.superado or not d.acoes ? p_token_id::text then
    raise exception 'Nenhuma ação em curso.' using errcode = 'check_violation';
  end if;
  select max(o) - 1 into v_i from jsonb_array_elements(d.leituras) with ordinality l(x, o) where l.x -> 'op' ->> 'id' = p_token_id::text;
  update public.vtt_access_challenges set
      tolerancia = greatest(0, d.tolerancia - 1), acoes = acoes - p_token_id::text,
      leituras = case when v_i is null then leituras else jsonb_set(leituras, array[v_i::text, 'f'],
        jsonb_build_object('antes', d.tolerancia, 'depois', greatest(0, d.tolerancia - 1))) end
   where id = d.id returning * into d;
  return jsonb_build_object('nova', false,
    'estado', case when v_p.id is not null then public.vtt_estado_do_ponto(d) else v_ab.estado end,
    'revision', coalesce(v_ab.revision, 0),
    'desafio', public.vtt_desafio_visto(d, public.is_campaign_owner(d.campaign_id, auth.uid())));
end $$;

-- ── 4. Passar um handout a outro personagem ──────────────────────────
-- Quem tem mostra a quem não tem: os dois ficam com ele.
create function public.handout_repassar(p_entry uuid, p_para uuid[], p_grupo boolean)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare cid uuid; sid uuid; alvo uuid[]; novos uuid[]; eid uuid;
begin
  select campaign_id into cid from public.campaign_narrative_entries where id = p_entry and excluida_em is null and tipo = 'handout';
  if cid is null then raise exception 'Handout não encontrado.' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.campaign_handout_posse p
                  where p.entry_id = p_entry and p.character_id in (select public.handout_meus_pjs(cid))) then
    raise exception 'Você não tem este handout.' using errcode = '42501';
  end if;
  if p_grupo then
    select coalesce(array_agg(x), '{}') into alvo from public.handout_pjs_da_campanha(cid) x;
  else
    select coalesce(array_agg(x), '{}') into alvo from unnest(coalesce(p_para, '{}')) x
     where x in (select public.handout_pjs_da_campanha(cid));
  end if;
  select coalesce(array_agg(x), '{}') into novos from unnest(alvo) x
   where not exists (select 1 from public.campaign_handout_posse p where p.entry_id = p_entry and p.character_id = x);
  if cardinality(novos) = 0 then
    raise exception 'Todos já têm este handout.' using errcode = '22023';
  end if;
  select id into sid from public.campaign_online_sessions
   where campaign_id = cid and ended_at is null order by started_at desc limit 1;
  insert into public.campaign_handout_entregas(campaign_id, entry_id, modo, personagens, grupo, session_id)
    values (cid, p_entry, 'entregue', novos, coalesce(p_grupo, false), sid)
    returning id into eid;
  insert into public.campaign_handout_posse(entry_id, character_id, campaign_id, entrega_id)
    select p_entry, x, cid, eid from unnest(novos) x
    on conflict do nothing;
  return eid;
end $$;
revoke all on function public.handout_repassar(uuid, uuid[], boolean) from public, anon;
grant execute on function public.handout_repassar(uuid, uuid[], boolean) to authenticated;

-- ── 5. Anotação só de quem escreveu ──────────────────────────────────
alter table public.campaign_bando_entradas add column privada boolean not null default false;
drop policy campaign_bando_entradas_ver on public.campaign_bando_entradas;
create policy campaign_bando_entradas_ver on public.campaign_bando_entradas
  for select to authenticated using (
    public.is_campaign_member(campaign_id, (select auth.uid())) and (not privada or criado_por = (select auth.uid())));
drop policy campaign_bando_entradas_editar on public.campaign_bando_entradas;
create policy campaign_bando_entradas_editar on public.campaign_bando_entradas
  for update to authenticated
  using (public.is_campaign_member(campaign_id, (select auth.uid())) and (not privada or criado_por = (select auth.uid())))
  with check (public.is_campaign_member(campaign_id, (select auth.uid())));
drop policy campaign_bando_entradas_apagar on public.campaign_bando_entradas;
create policy campaign_bando_entradas_apagar on public.campaign_bando_entradas
  for delete to authenticated using (
    public.is_campaign_member(campaign_id, (select auth.uid())) and excluida_em is not null
    and (not privada or criado_por = (select auth.uid())));

create or replace function public.bando_entrada_carimbo()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    new.campaign_id := old.campaign_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    -- Só quem escreveu decide quem lê.
    if new.privada is distinct from old.privada and auth.uid() is not null and old.criado_por <> auth.uid() then
      new.privada := old.privada;
    end if;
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

commit;

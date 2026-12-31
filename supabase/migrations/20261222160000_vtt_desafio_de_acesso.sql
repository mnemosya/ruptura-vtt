-- =====================================================================
-- Desafio de Acesso na porta (livro 1.5, capítulo 19)
--
-- Uma porta pode ter um desafio: Código secreto (um dado por posição),
-- Leitura, Tolerância e Contramedida. As tentativas ficam registradas na
-- porta, então trocar de operador não reinicia nada.
--
-- O CÓDIGO NÃO CHEGA AO JOGADOR. A tabela só é legível pelo narrador; o
-- jogador lê por `vtt_ler_desafios`, que monta o que ele pode saber, e
-- quem confere a combinação é `vtt_tentar_acesso`.
--
-- A regra pura, para a prévia do narrador e os testes, está em
-- src/lib/rulesetV12/accessChallenge.ts.
-- =====================================================================
begin;

create table public.vtt_access_challenges (
  opening_id uuid primary key references public.vtt_wall_openings(id) on delete cascade,
  scene_id uuid not null,
  campaign_id uuid not null,
  modelo text not null default '' check (char_length(modelo) <= 120),
  -- Mecânica pede Kit de Lockpicking e Precisão; digital, Kit de Intrusão Digital e Tecnomagia.
  mecanica boolean not null,
  -- Faces do dado de cada posição, na ordem do Código.
  dados smallint[] not null check (cardinality(dados) between 2 and 5 and dados <@ array[4, 6, 8, 10]::smallint[]),
  codigo smallint[] not null,
  leitura text not null check (leitura in ('direcional', 'confirmacao')),
  tolerancia_max smallint not null check (tolerancia_max between 1 and 6),
  tolerancia smallint not null,
  contramedida text not null check (contramedida in ('alarme', 'alterar', 'bloquear', 'emperrar', 'sinais', 'outra')),
  contramedida_texto text not null default '' check (char_length(contramedida_texto) <= 400),
  contramedida_visivel boolean not null default false,
  -- [{"v":[1,2],"op":{"id","nome","sigla"},"f":{"antes":2,"depois":1}}]; "f" só na tentativa que encerrou a ação.
  leituras jsonb not null default '[]' check (jsonb_typeof(leituras) = 'array' and jsonb_array_length(leituras) <= 300),
  -- Ação em curso de cada operador: {"<token>":{"feitas":1,"max":2}}.
  acoes jsonb not null default '{}' check (jsonb_typeof(acoes) = 'object'),
  -- Posições (de 1 em diante) que o narrador revelou aos jogadores.
  reveladas smallint[] not null default '{}',
  -- Valores que o narrador contou que não estão no Código, como "0-4" (posição-valor).
  riscos text[] not null default '{}' check (cardinality(riscos) <= 60),
  marcador_id uuid,
  superado boolean not null default false,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint vtt_access_challenges_tolerancia check (tolerancia between 0 and tolerancia_max),
  constraint vtt_access_challenges_codigo check (cardinality(codigo) = cardinality(dados)),
  constraint vtt_access_challenges_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
create index vtt_access_challenges_scene_idx on public.vtt_access_challenges (scene_id);

alter table public.vtt_access_challenges enable row level security;
revoke all on public.vtt_access_challenges from anon, authenticated;
grant select on public.vtt_access_challenges to authenticated;
create policy vtt_access_challenges_select on public.vtt_access_challenges for select to authenticated
  using (public.is_campaign_owner(campaign_id));
comment on table public.vtt_access_challenges is
  'Desafio de Acesso de uma porta. Tem o Código: só o narrador lê a linha; o jogador lê por vtt_ler_desafios.';

create trigger vtt_congela_vtt_access_challenges before insert or update or delete on public.vtt_access_challenges
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

create function public.vtt_validar_desafio() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if exists (select 1 from generate_subscripts(new.dados, 1) i
              where new.codigo[i] is null or new.codigo[i] < 1 or new.codigo[i] > new.dados[i]) then
    raise exception 'O Código não cabe nos dados.' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' then new.revision := old.revision + 1; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger vtt_validar_desafio before insert or update on public.vtt_access_challenges
  for each row execute function public.vtt_validar_desafio();

-- Mesmo canal das paredes; quem recebe relê só os desafios. O aviso não leva dado nenhum.
create function public.vtt_avisar_desafio_alterado() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_linha public.vtt_access_challenges;
begin
  if tg_op = 'DELETE' then v_linha := old; else v_linha := new; end if;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', v_linha.scene_id::text),
    'access_changed',
    'campaign:' || v_linha.campaign_id::text || ':scene:' || v_linha.scene_id::text || ':vtt:walls-changed',
    true
  );
  return null;
end $$;
create trigger vtt_avisar_desafio_alterado after insert or update or delete on public.vtt_access_challenges
  for each row execute function public.vtt_avisar_desafio_alterado();

-- Trancar de novo uma porta já superada recomeça o desafio com o mesmo Código.
create function public.vtt_reiniciar_desafio_ao_trancar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.vtt_access_challenges
     set superado = false, leituras = '[]', acoes = '{}', tolerancia = tolerancia_max, marcador_id = null
   where opening_id = new.id and superado;
  return null;
end $$;
create trigger vtt_reiniciar_desafio_ao_trancar after update of estado on public.vtt_wall_openings
  for each row when (new.estado = 'trancada' and old.estado is distinct from 'trancada')
  execute function public.vtt_reiniciar_desafio_ao_trancar();

-- ── O que cada um vê ─────────────────────────────────────────────────

create function public.vtt_desafio_visto(d public.vtt_access_challenges, p_narrador boolean) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', d.opening_id,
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
    -- Valor de cada posição revelada; 0 nas outras.
    'reveladas', (select jsonb_agg(case when i = any(d.reveladas) then d.codigo[i] else 0 end order by i)
                    from generate_subscripts(d.codigo, 1) i),
    'riscos', to_jsonb(d.riscos),
    'leituras', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'v', l.x -> 'v', 'op', l.x -> 'op', 'f', l.x -> 'f',
          'n', (select count(*) from generate_subscripts(d.codigo, 1) i where (l.x -> 'v' ->> (i - 1))::int = d.codigo[i]),
          -- Confirmação diz só quantas; posição a posição, só o narrador sabe.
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
revoke all on function public.vtt_desafio_visto(public.vtt_access_challenges, boolean) from public, anon, authenticated;

create function public.vtt_ler_desafios(p_scene_id uuid) returns jsonb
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
      join public.vtt_wall_openings a on a.id = d.opening_id
     where d.scene_id = p_scene_id
       and (v_narrador or a.estado <> 'secreta')
  ), '[]'::jsonb);
end $$;
revoke all on function public.vtt_ler_desafios(uuid) from public, anon;
grant execute on function public.vtt_ler_desafios(uuid) to authenticated;

-- ── Narrador ─────────────────────────────────────────────────────────

-- Grava as chaves enviadas e mantém as outras. `p_desafio` nulo tira o
-- desafio da porta. Com `p_revision`, recusa se algo mudou no meio.
create function public.vtt_gravar_desafio(
  p_abertura_id uuid, p_desafio jsonb, p_estado text default null, p_revision integer default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  d public.vtt_access_challenges;
  v_havia boolean;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null or v_ab.tipo <> 'porta' then
    raise exception 'Porta não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.is_campaign_owner(v_ab.campaign_id, auth.uid()) or not public.vtt_pode_interagir_cena(v_ab.scene_id) then
    raise exception 'Só o narrador prepara o desafio.' using errcode = '42501';
  end if;
  if p_estado is not null and p_estado not in ('aberta', 'fechada', 'trancada', 'secreta') then
    raise exception 'Estado de porta inválido.' using errcode = 'invalid_parameter_value';
  end if;
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id for update;
  v_havia := found;
  if p_revision is not null and coalesce(d.revision, 0) <> p_revision then
    raise exception 'O desafio mudou em outra sessão.' using errcode = 'serialization_failure';
  end if;

  -- A porta antes do desafio: trancar uma porta superada reinicia a linha, e o que vem a seguir vale por cima.
  if p_estado is not null and p_estado <> v_ab.estado then
    update public.vtt_wall_openings set estado = p_estado where id = p_abertura_id returning * into v_ab;
    select * into d from public.vtt_access_challenges where opening_id = p_abertura_id;
  end if;

  if p_desafio is null or jsonb_typeof(p_desafio) = 'null' then
    delete from public.vtt_access_challenges where opening_id = p_abertura_id;
    return jsonb_build_object('desafio', null, 'estado', v_ab.estado, 'revision', v_ab.revision);
  end if;

  d.opening_id := v_ab.id; d.scene_id := v_ab.scene_id; d.campaign_id := v_ab.campaign_id;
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

  if v_havia then
    update public.vtt_access_challenges set
      modelo = d.modelo, mecanica = d.mecanica, dados = d.dados, codigo = d.codigo, leitura = d.leitura,
      tolerancia_max = d.tolerancia_max, tolerancia = d.tolerancia, contramedida = d.contramedida,
      contramedida_texto = d.contramedida_texto, contramedida_visivel = d.contramedida_visivel,
      leituras = d.leituras, acoes = d.acoes, reveladas = d.reveladas, riscos = d.riscos,
      marcador_id = d.marcador_id, superado = d.superado
     where opening_id = p_abertura_id returning * into d;
  else
    insert into public.vtt_access_challenges (
      opening_id, scene_id, campaign_id, modelo, mecanica, dados, codigo, leitura, tolerancia_max, tolerancia,
      contramedida, contramedida_texto, contramedida_visivel, leituras, acoes, reveladas, riscos, marcador_id, superado
    ) values (
      d.opening_id, d.scene_id, d.campaign_id, d.modelo, d.mecanica, d.dados, d.codigo, d.leitura, d.tolerancia_max, d.tolerancia,
      d.contramedida, d.contramedida_texto, d.contramedida_visivel, d.leituras, d.acoes,
      coalesce(d.reveladas, '{}'), coalesce(d.riscos, '{}'), d.marcador_id, d.superado
    ) returning * into d;
  end if;
  return jsonb_build_object('desafio', public.vtt_desafio_visto(d, true), 'estado', v_ab.estado, 'revision', v_ab.revision);
end $$;
revoke all on function public.vtt_gravar_desafio(uuid, jsonb, text, integer) from public, anon;
grant execute on function public.vtt_gravar_desafio(uuid, jsonb, text, integer) to authenticated;

-- ── Quem opera ───────────────────────────────────────────────────────

-- O token está nesta cena, é de quem pede e fica a até 2 m do meio da
-- porta (mesma conta de vtt_usar_porta). O narrador não tem distância.
create function public.vtt_operador_da_porta(p_ab public.vtt_wall_openings, p_token_id uuid) returns public.vtt_tokens
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_t public.vtt_tokens;
  v_a jsonb; v_b jsonb;
  v_ax double precision; v_ay double precision; v_bx double precision; v_by double precision;
begin
  if not public.vtt_pode_interagir_cena(p_ab.scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  select * into v_t from public.vtt_tokens where id = p_token_id and scene_id = p_ab.scene_id;
  if v_t.id is null or not public.can_move_vtt_token(v_t.id, auth.uid()) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  if public.is_campaign_owner(p_ab.campaign_id, auth.uid()) then return v_t; end if;
  select w.pontos -> p_ab.segmento, w.pontos -> (p_ab.segmento + 1) into v_a, v_b from public.vtt_walls w where w.id = p_ab.wall_id;
  v_ax := sqrt(3) * ((v_a->>'q')::double precision + (v_a->>'r')::double precision / 2);
  v_ay := 1.5 * (v_a->>'r')::double precision;
  v_bx := sqrt(3) * ((v_b->>'q')::double precision + (v_b->>'r')::double precision / 2);
  v_by := 1.5 * (v_b->>'r')::double precision;
  if sqrt(power(sqrt(3) * ((v_t.q + v_t.offset_q) + (v_t.r + v_t.offset_r) / 2.0) - (v_ax + (v_bx - v_ax) * p_ab.t), 2)
        + power(1.5 * (v_t.r + v_t.offset_r) - (v_ay + (v_by - v_ay) * p_ab.t), 2)) / sqrt(3) > 2 then
    raise exception 'A porta está fora do alcance.' using errcode = '42501';
  end if;
  return v_t;
end $$;
revoke all on function public.vtt_operador_da_porta(public.vtt_wall_openings, uuid) from public, anon, authenticated;

-- Uma tentativa. A primeira abre a Ação de Acessar com `p_max` tentativas
-- (perícia e Auxílios, contados pelo servidor da mesa); a última sem
-- acerto encerra a ação e consome 1 de Tolerância. Acertar destranca.
create function public.vtt_tentar_acesso(
  p_abertura_id uuid, p_token_id uuid, p_combinacao integer[], p_max integer
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_t public.vtt_tokens;
  d public.vtt_access_challenges;
  v_acao jsonb; v_nova boolean; v_feitas integer; v_max integer; v_antes integer; v_l jsonb;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
  v_t := public.vtt_operador_da_porta(v_ab, p_token_id);
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id for update;
  if d.opening_id is null then raise exception 'Esta porta não tem desafio.' using errcode = 'no_data_found'; end if;
  if v_ab.estado <> 'trancada' or d.superado then
    raise exception 'A porta não está trancada.' using errcode = 'check_violation';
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
     where opening_id = p_abertura_id returning * into d;
    update public.vtt_wall_openings set estado = 'fechada' where id = p_abertura_id returning * into v_ab;
  elsif v_feitas >= v_max then
    v_l := v_l || jsonb_build_object('f', jsonb_build_object('antes', v_antes, 'depois', greatest(0, v_antes - 1)));
    update public.vtt_access_challenges set tolerancia = greatest(0, v_antes - 1), acoes = acoes - v_t.id::text,
           leituras = leituras || jsonb_build_array(v_l)
     where opening_id = p_abertura_id returning * into d;
  else
    update public.vtt_access_challenges set leituras = leituras || jsonb_build_array(v_l),
           acoes = acoes || jsonb_build_object(v_t.id::text, jsonb_build_object('feitas', v_feitas, 'max', v_max))
     where opening_id = p_abertura_id returning * into d;
  end if;
  return jsonb_build_object('nova', v_nova, 'estado', v_ab.estado, 'revision', v_ab.revision,
    'desafio', public.vtt_desafio_visto(d, public.is_campaign_owner(d.campaign_id, auth.uid())));
end $$;
revoke all on function public.vtt_tentar_acesso(uuid, uuid, integer[], integer) from public, anon;
grant execute on function public.vtt_tentar_acesso(uuid, uuid, integer[], integer) to authenticated;

-- Encerrar antes da última tentativa também consome 1 de Tolerância.
create function public.vtt_encerrar_acesso(p_abertura_id uuid, p_token_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  d public.vtt_access_challenges;
  v_i integer;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null then raise exception 'Porta não encontrada.' using errcode = 'no_data_found'; end if;
  -- Sair de perto não prende a ação: encerrar não exige alcance.
  if not public.vtt_pode_interagir_cena(v_ab.scene_id) or not public.can_move_vtt_token(p_token_id, auth.uid()) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  select * into d from public.vtt_access_challenges where opening_id = p_abertura_id for update;
  if d.opening_id is null or d.superado or not d.acoes ? p_token_id::text then
    raise exception 'Nenhuma ação em curso.' using errcode = 'check_violation';
  end if;
  select max(o) - 1 into v_i from jsonb_array_elements(d.leituras) with ordinality l(x, o) where l.x -> 'op' ->> 'id' = p_token_id::text;
  update public.vtt_access_challenges set
      tolerancia = greatest(0, d.tolerancia - 1), acoes = acoes - p_token_id::text,
      leituras = case when v_i is null then leituras else jsonb_set(leituras, array[v_i::text, 'f'],
        jsonb_build_object('antes', d.tolerancia, 'depois', greatest(0, d.tolerancia - 1))) end
   where opening_id = p_abertura_id returning * into d;
  return jsonb_build_object('nova', false, 'estado', v_ab.estado, 'revision', v_ab.revision,
    'desafio', public.vtt_desafio_visto(d, public.is_campaign_owner(d.campaign_id, auth.uid())));
end $$;
revoke all on function public.vtt_encerrar_acesso(uuid, uuid) from public, anon;
grant execute on function public.vtt_encerrar_acesso(uuid, uuid) to authenticated;

-- ── Duplicar a cena leva os desafios ─────────────────────────────────
create or replace function public.duplicate_vtt_scene(
  p_scene_id uuid,
  p_nome     text default null,
  -- 'completa' = tudo que é reusável; 'mapa' = só cenário (config,
  -- camadas, imagens e terreno). São os dois modos que o diálogo
  -- oferece; a duplicação seletiva por categoria é fase 5.
  p_modo     text default 'completa'
) returns vtt_scenes
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := auth.uid();
  v_origem   vtt_scenes;
  v_nova     vtt_scenes;
  v_nome     text;
  v_ordem    integer;
  v_map_tok  jsonb := '{}'::jsonb;
  v_map_obj  jsonb := '{}'::jsonb;
  v_map_par  jsonb := '{}'::jsonb;
begin
  if p_modo not in ('completa', 'mapa') then
    raise exception 'Modo de duplicação desconhecido: %', p_modo using errcode = 'invalid_parameter_value';
  end if;

  select * into v_origem from vtt_scenes where id = p_scene_id;
  if v_origem.id is null then
    raise exception 'Cena não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.is_campaign_owner(v_origem.campaign_id, v_uid) then
    raise exception 'Só o narrador duplica cenas.' using errcode = '42501';
  end if;

  v_nome := coalesce(nullif(btrim(p_nome), ''), v_origem.nome || ' (cópia)');

  select coalesce(max(ordem), -1) + 1 into v_ordem
    from vtt_scenes where campaign_id = v_origem.campaign_id;

  -- A cópia nasce NÃO arquivada mesmo que a origem esteja: duplicar uma
  -- cena arquivada é justamente como se reaproveita um mapa guardado, e
  -- a cópia nascer congelada obrigaria a restaurá-la em seguida.
  insert into vtt_scenes (
    campaign_id, nome, local, resumo, largura, altura, ativa, camadas,
    ordem, duplicated_from_id, created_by, updated_by, visao_ligada
  ) values (
    v_origem.campaign_id, v_nome, v_origem.local, v_origem.resumo,
    v_origem.largura, v_origem.altura, false, v_origem.camadas,
    v_ordem, v_origem.id, v_uid, v_uid, v_origem.visao_ligada
  ) returning * into v_nova;

  -- ── Imagens: a mesma colocação, o MESMO asset ──────────────────────
  insert into vtt_scene_images (
    scene_id, campaign_id, image_id, papel, centro_q, centro_r,
    largura_m, altura_m, rotacao_graus, opacidade, camada, z,
    visivel, travado, criador_id
  )
  select v_nova.id, campaign_id, image_id, papel, centro_q, centro_r,
         largura_m, altura_m, rotacao_graus, opacidade, camada, z,
         visivel, travado, v_uid
    from vtt_scene_images where scene_id = p_scene_id;

  -- ── Terreno ────────────────────────────────────────────────────────
  insert into vtt_terrain (scene_id, campaign_id, q, r, tipo, updated_by)
  select v_nova.id, campaign_id, q, r, tipo, v_uid
    from vtt_terrain where scene_id = p_scene_id;

  -- ── Paredes e aberturas: são cenário, vão nos dois modos ───────────
  with origem as (
    select w.*, gen_random_uuid() as novo_id
      from public.vtt_walls w where w.scene_id = p_scene_id
  ), inseridas as (
    insert into public.vtt_walls (id, scene_id, campaign_id, criador_id, tipo, pontos, bloqueia_movimento)
    select novo_id, v_nova.id, campaign_id, v_uid, tipo, pontos, bloqueia_movimento from origem
    returning id
  )
  select coalesce(jsonb_object_agg(origem.id::text, origem.novo_id::text), '{}'::jsonb)
    into v_map_par
    from origem;

  insert into public.vtt_wall_openings (wall_id, scene_id, campaign_id, tipo, segmento, t, largura_m, estado)
  select (v_map_par ->> a.wall_id::text)::uuid, v_nova.id, a.campaign_id, a.tipo, a.segmento, a.t, a.largura_m, a.estado
    from public.vtt_wall_openings a where a.scene_id = p_scene_id;

  -- O desafio vai com a porta, do começo: mesmo Código, sem tentativas.
  insert into public.vtt_access_challenges (
    opening_id, scene_id, campaign_id, modelo, mecanica, dados, codigo, leitura,
    tolerancia_max, tolerancia, contramedida, contramedida_texto, contramedida_visivel
  )
  select n.id, v_nova.id, d.campaign_id, d.modelo, d.mecanica, d.dados, d.codigo, d.leitura,
         d.tolerancia_max, d.tolerancia_max, d.contramedida, d.contramedida_texto, d.contramedida_visivel
    from public.vtt_access_challenges d
    join public.vtt_wall_openings a on a.id = d.opening_id
    join public.vtt_wall_openings n on n.scene_id = v_nova.id and n.tipo = 'porta'
     and n.wall_id = (v_map_par ->> a.wall_id::text)::uuid
     and n.segmento = a.segmento and n.t = a.t and n.largura_m = a.largura_m
   where d.scene_id = p_scene_id
  on conflict (opening_id) do nothing;

  if p_modo = 'mapa' then
    return v_nova;
  end if;

  -- ── Tokens, guardando velho→novo ───────────────────────────────────
  with origem as (
    select t.*, gen_random_uuid() as novo_id
      from vtt_tokens t where t.scene_id = p_scene_id
  ), inseridos as (
    insert into vtt_tokens (
      id, scene_id, campaign_id, character_id, nome, sigla, lado, vertente,
      q, r, tamanho, bloqueado, visivel, orientacao, pegada_personalizada,
      retrato_url, pv_atual, pv_max, condicoes, pv_publico, pe_publico,
      mana_publica, offset_q, offset_r, retrato_image_id
    )
    select novo_id, v_nova.id, campaign_id, character_id, nome, sigla, lado, vertente,
           q, r, tamanho, bloqueado, visivel, orientacao, pegada_personalizada,
           retrato_url, pv_atual, pv_max, condicoes, pv_publico, pe_publico,
           mana_publica, offset_q, offset_r, retrato_image_id
      from origem
    returning id
  )
  select coalesce(jsonb_object_agg(origem.id::text, origem.novo_id::text), '{}'::jsonb)
    into v_map_tok
    from origem;

  -- ── Áreas, com a aura reapontada para o token NOVO ─────────────────
  insert into vtt_areas (
    scene_id, campaign_id, tipo, origem_q, origem_r, direcao_graus,
    raio_m, comprimento_m, largura_m, altura_m, lado_m, abertura_graus,
    nivel_origem_m, modo_linha, pontos, token_id, cor, opacidade,
    rotulo, visivel, criador_id
  )
  select v_nova.id, campaign_id, tipo, origem_q, origem_r, direcao_graus,
         raio_m, comprimento_m, largura_m, altura_m, lado_m, abertura_graus,
         nivel_origem_m, modo_linha, pontos,
         -- Uma aura cujo token não veio junto perderia o dono. Não
         -- acontece hoje (tokens são copiados inteiros), mas deixar o
         -- `token_id` original entrar seria pior que deixá-lo nulo:
         -- seria a cópia mexendo no estado da cena de origem.
         case when token_id is null then null
              else (v_map_tok ->> token_id::text)::uuid end,
         cor, opacidade, rotulo, visivel, v_uid
    from vtt_areas where scene_id = p_scene_id;

  -- ── Objetos, guardando velho→novo ──────────────────────────────────
  with origem as (
    select o.*, gen_random_uuid() as novo_id
      from vtt_objects o where o.scene_id = p_scene_id
  ), inseridos as (
    insert into vtt_objects (
      id, scene_id, campaign_id, nome, preset, bloqueia_movimento,
      terreno_projetado, grau_cobertura, categoria, pd, pd_max,
      visivel, travado, criador_id
    )
    select novo_id, v_nova.id, campaign_id, nome, preset, bloqueia_movimento,
           terreno_projetado, grau_cobertura, categoria, pd, pd_max,
           visivel, travado, v_uid
      from origem
    returning id
  )
  select coalesce(jsonb_object_agg(origem.id::text, origem.novo_id::text), '{}'::jsonb)
    into v_map_obj
    from origem;

  insert into vtt_object_cells (object_id, scene_id, q, r)
  select (v_map_obj ->> c.object_id::text)::uuid, v_nova.id, c.q, c.r
    from vtt_object_cells c where c.scene_id = p_scene_id;

  -- ── Marcações: só as PERSISTENTES ──────────────────────────────────
  -- 'rodada' e 'combate' são amarradas a um combate que a cópia não
  -- herda (a trilha não vem junto); copiá-las criaria marcas que nunca
  -- expiram, porque a rodada que as apagaria não existe nesta cena.
  insert into vtt_marks (
    scene_id, campaign_id, autor_id, tipo, pontos, texto, cor,
    espessura, opacidade, privada, sinal, duracao
  )
  select v_nova.id, campaign_id, autor_id, tipo, pontos, texto, cor,
         espessura, opacidade, privada, sinal, duracao
    from vtt_marks
   where scene_id = p_scene_id and duracao = 'persistente';

  -- Desenhos e textos acompanham apenas a cópia completa da cena.
  insert into public.vtt_scene_annotations (
    scene_id, campaign_id, autor_id, tipo, pontos, texto, cor, espessura, tamanho, privada
  )
  select v_nova.id, campaign_id, autor_id, tipo, pontos, texto, cor, espessura, tamanho, privada
    from public.vtt_scene_annotations where scene_id = p_scene_id;

  return v_nova;
end;
$$;

commit;

-- =====================================================================
-- Trama (livro 1.5, capítulo 20, Tecendo a Malha)
--
-- Uma Trama pertence à cena: a malha que o narrador desenha e o estado do
-- jogo (Detecção, Sessões). As regras são puras e ficam em
-- src/lib/rulesetV12/trama.ts e src/features/vtt/dominio/tramaSessao.ts.
--
-- O JOGADOR SÓ PEDE. Quem resolve é a mesa do narrador, com a permissão
-- dele, e a cada gravação ela manda junto `visao`: a cópia sem segredos.
-- `malha` e `estado` nunca saem para o jogador; ele lê por
-- `vtt_ler_tramas`, que ainda tira da visão o que é só de quem opera.
-- =====================================================================
begin;

create table public.vtt_tramas (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null,
  campaign_id uuid not null,
  nome text not null default 'Trama' check (char_length(nome) <= 80),
  classe text not null check (classe in ('civil', 'corporativa', 'imperial')),
  -- Ligado, as ações acontecem sem esperar o narrador.
  auto boolean not null default false,
  malha jsonb not null check (jsonb_typeof(malha) = 'object' and octet_length(malha::text) <= 400000),
  estado jsonb not null default '{}' check (jsonb_typeof(estado) = 'object' and octet_length(estado::text) <= 400000),
  visao jsonb not null default '{}' check (jsonb_typeof(visao) = 'object'),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vtt_tramas_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
create index vtt_tramas_scene_idx on public.vtt_tramas (scene_id);

-- Uma ação esperando o narrador, no máximo uma por personagem.
create table public.vtt_trama_pedidos (
  id uuid primary key default gen_random_uuid(),
  trama_id uuid not null references public.vtt_tramas(id) on delete cascade,
  token_id uuid not null references public.vtt_tokens(id) on delete cascade,
  autor uuid not null,
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 20000),
  created_at timestamptz not null default now(),
  unique (trama_id, token_id)
);

-- Como a Trama estava antes de cada mudança, para Desfazer.
create table public.vtt_trama_passos (
  seq bigint generated always as identity primary key,
  trama_id uuid not null references public.vtt_tramas(id) on delete cascade,
  autor uuid not null,
  dados jsonb not null
);
create index vtt_trama_passos_trama_idx on public.vtt_trama_passos (trama_id, seq desc);

alter table public.vtt_tramas enable row level security;
alter table public.vtt_trama_pedidos enable row level security;
alter table public.vtt_trama_passos enable row level security;
revoke all on public.vtt_tramas, public.vtt_trama_pedidos, public.vtt_trama_passos from anon, authenticated;
grant select on public.vtt_tramas, public.vtt_trama_passos to authenticated;
create policy vtt_tramas_select on public.vtt_tramas for select to authenticated
  using (public.is_campaign_owner(campaign_id));
create policy vtt_trama_passos_select on public.vtt_trama_passos for select to authenticated
  using (exists (select 1 from public.vtt_tramas t where t.id = trama_id and public.is_campaign_owner(t.campaign_id)));
comment on table public.vtt_tramas is
  'Trama de uma cena. Tem tudo o que está oculto: só o narrador lê a linha; o jogador lê por vtt_ler_tramas.';

create trigger vtt_congela_vtt_tramas before insert or update or delete on public.vtt_tramas
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

-- Mesmo canal das paredes; quem recebe relê só as Tramas. O aviso não leva dado nenhum.
create function public.vtt_avisar_trama_alterada() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cena uuid; v_campanha uuid;
begin
  if tg_table_name = 'vtt_tramas' then
    if tg_op = 'DELETE' then v_cena := old.scene_id; v_campanha := old.campaign_id;
    else v_cena := new.scene_id; v_campanha := new.campaign_id; end if;
  elsif tg_op = 'DELETE' then
    select t.scene_id, t.campaign_id into v_cena, v_campanha from public.vtt_tramas t where t.id = old.trama_id;
  else
    select t.scene_id, t.campaign_id into v_cena, v_campanha from public.vtt_tramas t where t.id = new.trama_id;
  end if;
  if v_cena is null then return null; end if;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', v_cena::text),
    'trama_changed',
    'campaign:' || v_campanha::text || ':scene:' || v_cena::text || ':vtt:walls-changed',
    true
  );
  return null;
end $$;
create trigger vtt_avisar_trama_alterada after insert or update or delete on public.vtt_tramas
  for each row execute function public.vtt_avisar_trama_alterada();
create trigger vtt_avisar_pedido_da_trama after insert or update or delete on public.vtt_trama_pedidos
  for each row execute function public.vtt_avisar_trama_alterada();

-- ── O que cada um vê ─────────────────────────────────────────────────

create function public.vtt_ler_tramas(p_scene_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_narrador boolean;
begin
  if not public.vtt_pode_ver_cena(p_scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  select public.is_campaign_owner(s.campaign_id, auth.uid()) into v_narrador from public.vtt_scenes s where s.id = p_scene_id;
  if v_narrador then
    return jsonb_build_object(
      'narrador', true,
      'tramas', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'revision', t.revision, 'nome', t.nome, 'classe', t.classe, 'auto', t.auto,
                 'malha', t.malha, 'estado', t.estado,
                 'passo', (select jsonb_build_object('seq', p.seq, 'autor', p.autor) from public.vtt_trama_passos p where p.trama_id = t.id order by p.seq desc limit 1))
               order by t.created_at, t.id)
          from public.vtt_tramas t where t.scene_id = p_scene_id), '[]'::jsonb),
      'pedidos', coalesce((
        select jsonb_agg(p.dados || jsonb_build_object('id', p.id, 'trama', p.trama_id, 'token', p.token_id, 'autor', p.autor) order by p.created_at)
          from public.vtt_trama_pedidos p join public.vtt_tramas t on t.id = p.trama_id where t.scene_id = p_scene_id), '[]'::jsonb));
  end if;
  return jsonb_build_object(
    'narrador', false,
    'tramas', coalesce((
      select jsonb_agg(t.visao || jsonb_build_object('id', t.id, 'revision', t.revision,
               'desfaz', t.auto and exists (
                 select 1 from public.vtt_trama_passos p
                  where p.seq = (select max(u.seq) from public.vtt_trama_passos u where u.trama_id = t.id) and p.autor = auth.uid()),
               'sessoes', coalesce((
                 select jsonb_agg(case when public.can_move_vtt_token((s.x ->> 'token')::uuid, auth.uid()) then s.x else s.x - 'privado' end order by s.o)
                   from jsonb_array_elements(coalesce(t.visao -> 'sessoes', '[]'::jsonb)) with ordinality s(x, o)), '[]'::jsonb))
             order by t.created_at, t.id)
        from public.vtt_tramas t where t.scene_id = p_scene_id), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(p.dados || jsonb_build_object('id', p.id, 'trama', p.trama_id, 'token', p.token_id) order by p.created_at)
        from public.vtt_trama_pedidos p join public.vtt_tramas t on t.id = p.trama_id
       where t.scene_id = p_scene_id and public.can_move_vtt_token(p.token_id, auth.uid())), '[]'::jsonb));
end $$;
revoke all on function public.vtt_ler_tramas(uuid) from public, anon;
grant execute on function public.vtt_ler_tramas(uuid) to authenticated;

-- ── Narrador ─────────────────────────────────────────────────────────

-- Cria ou muda uma Trama. `p_passo` guarda como ela estava antes;
-- `p_desfaz` gasta o passo que está sendo desfeito; `p_pedido_id` é a ação
-- resolvida por esta gravação: se outra tela já resolveu, nada é gravado.
create function public.vtt_gravar_trama(
  p_id uuid, p_scene_id uuid, p_dados jsonb, p_revision integer default null,
  p_passo jsonb default null, p_pedido_id uuid default null, p_desfaz bigint default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_t public.vtt_tramas;
  v_campanha uuid;
  v_autor uuid := auth.uid();
begin
  select campaign_id into v_campanha from public.vtt_scenes where id = p_scene_id;
  if v_campanha is null or not public.is_campaign_owner(v_campanha, auth.uid()) or not public.vtt_pode_interagir_cena(p_scene_id) then
    raise exception 'Só o narrador monta a Trama.' using errcode = '42501';
  end if;
  select * into v_t from public.vtt_tramas where id = p_id for update;
  if v_t.id is not null and v_t.scene_id <> p_scene_id then
    raise exception 'Trama de outra cena.' using errcode = '42501';
  end if;
  if p_revision is not null and coalesce(v_t.revision, 0) <> p_revision then
    raise exception 'A Trama mudou em outra tela.' using errcode = 'serialization_failure';
  end if;
  if p_pedido_id is not null then
    delete from public.vtt_trama_pedidos where id = p_pedido_id and trama_id = p_id returning autor into v_autor;
    if not found then raise exception 'Esta ação já foi resolvida.' using errcode = 'serialization_failure'; end if;
  end if;
  if p_desfaz is not null then
    delete from public.vtt_trama_passos
     where seq = p_desfaz and trama_id = p_id and seq = (select max(seq) from public.vtt_trama_passos where trama_id = p_id);
    if not found then raise exception 'A Trama mudou em outra tela.' using errcode = 'serialization_failure'; end if;
  end if;

  if v_t.id is null then
    if (select count(*) from public.vtt_tramas where scene_id = p_scene_id) >= 20 then
      raise exception 'Tramas demais nesta cena.' using errcode = 'program_limit_exceeded';
    end if;
    insert into public.vtt_tramas (id, scene_id, campaign_id, nome, classe, auto, malha, estado, visao)
    values (p_id, p_scene_id, v_campanha, p_dados ->> 'nome', p_dados ->> 'classe', (p_dados ->> 'auto')::boolean,
            p_dados -> 'malha', p_dados -> 'estado', p_dados -> 'visao')
    returning * into v_t;
  else
    update public.vtt_tramas
       set nome = p_dados ->> 'nome', classe = p_dados ->> 'classe', auto = (p_dados ->> 'auto')::boolean,
           malha = p_dados -> 'malha', estado = p_dados -> 'estado', visao = p_dados -> 'visao',
           revision = revision + 1, updated_at = now()
     where id = p_id returning * into v_t;
  end if;
  if p_passo is not null then
    insert into public.vtt_trama_passos (trama_id, autor, dados) values (p_id, v_autor, p_passo);
    delete from public.vtt_trama_passos where trama_id = p_id
       and seq < (select seq from public.vtt_trama_passos where trama_id = p_id order by seq desc offset 39 limit 1);
  end if;
  return jsonb_build_object('id', v_t.id, 'revision', v_t.revision,
    'passo', (select jsonb_build_object('seq', p.seq, 'autor', p.autor) from public.vtt_trama_passos p where p.trama_id = p_id order by p.seq desc limit 1));
end $$;
revoke all on function public.vtt_gravar_trama(uuid, uuid, jsonb, integer, jsonb, uuid, bigint) from public, anon;
grant execute on function public.vtt_gravar_trama(uuid, uuid, jsonb, integer, jsonb, uuid, bigint) to authenticated;

create function public.vtt_remover_trama(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t public.vtt_tramas;
begin
  select * into v_t from public.vtt_tramas where id = p_id;
  if v_t.id is null then return; end if;
  if not public.is_campaign_owner(v_t.campaign_id, auth.uid()) or not public.vtt_pode_interagir_cena(v_t.scene_id) then
    raise exception 'Só o narrador monta a Trama.' using errcode = '42501';
  end if;
  delete from public.vtt_tramas where id = p_id;
end $$;
revoke all on function public.vtt_remover_trama(uuid) from public, anon;
grant execute on function public.vtt_remover_trama(uuid) to authenticated;

-- ── Jogador ──────────────────────────────────────────────────────────

-- Um pedido por personagem de cada vez. Desplugar nunca espera: toma o lugar do que estiver pendente.
create function public.vtt_pedir_na_trama(p_trama_id uuid, p_token_id uuid, p_dados jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t public.vtt_tramas; v_id uuid;
begin
  select * into v_t from public.vtt_tramas where id = p_trama_id;
  if v_t.id is null or not public.vtt_pode_interagir_cena(v_t.scene_id) then
    raise exception 'Trama não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.can_move_vtt_token(p_token_id, auth.uid())
     or not exists (select 1 from public.vtt_tokens where id = p_token_id and scene_id = v_t.scene_id) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  if p_dados ->> 'acao' = 'desplugar' then
    delete from public.vtt_trama_pedidos where trama_id = p_trama_id and token_id = p_token_id;
  end if;
  insert into public.vtt_trama_pedidos (trama_id, token_id, autor, dados)
  values (p_trama_id, p_token_id, auth.uid(), p_dados)
  on conflict (trama_id, token_id) do nothing returning id into v_id;
  if v_id is null then raise exception 'Já há uma ação esperando o narrador.' using errcode = 'unique_violation'; end if;
  return v_id;
end $$;
revoke all on function public.vtt_pedir_na_trama(uuid, uuid, jsonb) from public, anon;
grant execute on function public.vtt_pedir_na_trama(uuid, uuid, jsonb) to authenticated;

-- Cancelar (quem pediu) ou recusar (narrador). Nada foi gasto ainda.
create function public.vtt_tirar_pedido_da_trama(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p public.vtt_trama_pedidos;
begin
  select * into v_p from public.vtt_trama_pedidos where id = p_id;
  if v_p.id is null then return; end if;
  if not public.can_move_vtt_token(v_p.token_id, auth.uid()) then
    raise exception 'Este pedido não é seu.' using errcode = '42501';
  end if;
  delete from public.vtt_trama_pedidos where id = p_id;
end $$;
revoke all on function public.vtt_tirar_pedido_da_trama(uuid) from public, anon;
grant execute on function public.vtt_tirar_pedido_da_trama(uuid) to authenticated;

-- ── Duplicar a cena leva a Trama, do começo ─────────────────────────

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
  v_map_ab   jsonb := '{}'::jsonb;
  v_trama    public.vtt_tramas;
  v_malha    text;
  v_de       text;
  v_para     text;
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

  -- ── Tramas: a malha vai nos dois modos, sem Sessão nem Detecção ────
  -- Porta tem id novo na cópia, então os ids dentro da malha acompanham.
  select coalesce(jsonb_object_agg(a.id::text, n.id::text), '{}'::jsonb) into v_map_ab
    from public.vtt_wall_openings a
    join public.vtt_wall_openings n on n.scene_id = v_nova.id and n.tipo = a.tipo
     and n.wall_id = (v_map_par ->> a.wall_id::text)::uuid
     and n.segmento = a.segmento and n.t = a.t and n.largura_m = a.largura_m
   where a.scene_id = p_scene_id;
  for v_trama in select * from public.vtt_tramas where scene_id = p_scene_id order by created_at loop
    v_malha := v_trama.malha::text;
    for v_de, v_para in select key, value from jsonb_each_text(v_map_ab) loop
      v_malha := replace(v_malha, v_de, v_para);
    end loop;
    insert into public.vtt_tramas (scene_id, campaign_id, nome, classe, auto, malha, estado, visao)
    values (v_nova.id, v_trama.campaign_id, v_trama.nome, v_trama.classe, v_trama.auto, v_malha::jsonb, '{}',
            v_trama.visao || jsonb_build_object('sessoes', '[]'::jsonb, 'det', 0, 'alerta', false));
  end loop;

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

  for v_trama in select * from public.vtt_tramas where scene_id = v_nova.id loop
    v_malha := v_trama.malha::text;
    for v_de, v_para in select key, value from jsonb_each_text(v_map_tok) loop
      v_malha := replace(v_malha, v_de, v_para);
    end loop;
    if v_malha <> v_trama.malha::text then update public.vtt_tramas set malha = v_malha::jsonb where id = v_trama.id; end if;
  end loop;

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

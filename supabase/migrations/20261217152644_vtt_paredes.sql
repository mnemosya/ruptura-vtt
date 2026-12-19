-- =====================================================================
-- Paredes traçadas (ferramenta Montar → Estrutura → Parede)
--
-- Uma parede é um TRAÇO livre sobre o mapa, não um objeto nem células:
-- uma polilinha em coordenada axial fracionária (a mesma das anotações).
-- Sozinha ela não esconde nada — a visão só passa a respeitar paredes
-- quando o narrador liga o modo de visão da cena (fase seguinte).
--
-- `bloqueia_movimento` é decisão do narrador, parede a parede. Como todo
-- bloqueio de movimento da mesa, é CONSULTIVO: o arrasto avisa quando
-- atravessa, nunca impede.
--
-- Escreve só o narrador. Lê quem pode ver a cena: o jogador precisa da
-- geometria para o aviso de movimento (e, depois, para a visão), mesmo
-- que a mesa não desenhe as paredes para ele.
-- =====================================================================
begin;

create table public.vtt_walls (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null,
  campaign_id uuid not null,
  criador_id uuid references auth.users(id) on delete set null,
  pontos jsonb not null check (jsonb_typeof(pontos) = 'array' and jsonb_array_length(pontos) between 2 and 512),
  bloqueia_movimento boolean not null default true,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  constraint vtt_walls_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
create index vtt_walls_scene_idx on public.vtt_walls (scene_id, created_at);

create function public.vtt_validar_parede() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p jsonb;
begin
  if tg_op = 'UPDATE' then
    if new.scene_id <> old.scene_id or new.campaign_id <> old.campaign_id then
      raise exception 'Uma parede não muda de cena.' using errcode = '42501';
    end if;
    new.revision := old.revision + 1;
  else
    -- Serializa inserções da mesma cena para o teto valer mesmo com pedidos simultâneos.
    perform pg_advisory_xact_lock(hashtextextended('vtt_walls:' || new.scene_id::text, 0));
    if (select count(*) from public.vtt_walls where scene_id = new.scene_id) >= 2000 then
      raise exception 'Esta cena atingiu o limite de 2000 paredes.' using errcode = 'check_violation';
    end if;
  end if;
  for p in select value from jsonb_array_elements(new.pontos) loop
    if jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'q') <> 'number'
      or jsonb_typeof(p -> 'r') <> 'number'
      or abs((p ->> 'q')::numeric) > 10000 or abs((p ->> 'r')::numeric) > 10000 then
      raise exception 'Ponto inválido na parede.' using errcode = 'check_violation';
    end if;
  end loop;
  return new;
end $$;
create trigger vtt_validar_parede before insert or update on public.vtt_walls
  for each row execute function public.vtt_validar_parede();

alter table public.vtt_walls enable row level security;
revoke all on public.vtt_walls from anon, authenticated;
grant select, insert, delete on public.vtt_walls to authenticated;
grant update (pontos, bloqueia_movimento) on public.vtt_walls to authenticated;

create policy vtt_walls_select on public.vtt_walls for select to authenticated
  using (public.vtt_pode_ver_cena(scene_id));
create policy vtt_walls_insert on public.vtt_walls for insert to authenticated
  with check (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id)
    and criador_id = (select auth.uid()));
create policy vtt_walls_update on public.vtt_walls for update to authenticated
  using (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id))
  with check (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id));
create policy vtt_walls_delete on public.vtt_walls for delete to authenticated
  using (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id));

create trigger vtt_congela_vtt_walls before insert or update or delete on public.vtt_walls
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

-- Aviso de "mudou" por canal privado da cena, sem payload de geometria:
-- quem recebe relê a lista (mesmo desenho das anotações).
create function public.vtt_paredes_canal_autorizado(p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.vtt_scenes s
    where s.id = (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):scene:([0-9a-fA-F-]{36}):vtt:walls-changed$'))[2]::uuid
      and s.campaign_id = (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):scene:([0-9a-fA-F-]{36}):vtt:walls-changed$'))[1]::uuid
      and public.vtt_pode_ver_cena(s.id)
  );
$$;
revoke all on function public.vtt_paredes_canal_autorizado(text) from public;
grant execute on function public.vtt_paredes_canal_autorizado(text) to authenticated;

create policy campaign_members_receive_walls_changed_channel
on realtime.messages for select to authenticated
using (public.vtt_paredes_canal_autorizado(realtime.topic()));

create function public.vtt_avisar_paredes_alteradas() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_linha public.vtt_walls;
begin
  if tg_op = 'DELETE' then v_linha := old; else v_linha := new; end if;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', v_linha.scene_id::text),
    'walls_changed',
    'campaign:' || v_linha.campaign_id::text || ':scene:' || v_linha.scene_id::text || ':vtt:walls-changed',
    true
  );
  return null;
end $$;
create trigger vtt_avisar_paredes_alteradas after insert or update or delete on public.vtt_walls
  for each row execute function public.vtt_avisar_paredes_alteradas();

comment on table public.vtt_walls is
  'Paredes traçadas pelo narrador: polilinhas em axial fracionário. Bloqueio de movimento consultivo e por parede; a visão só as respeita com o modo de visão da cena ligado.';

-- A duplicação leva as paredes nos dois modos: elas são cenário, como o terreno.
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
    ordem, duplicated_from_id, created_by, updated_by
  ) values (
    v_origem.campaign_id, v_nome, v_origem.local, v_origem.resumo,
    v_origem.largura, v_origem.altura, false, v_origem.camadas,
    v_ordem, v_origem.id, v_uid, v_uid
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

  -- ── Paredes: são cenário, vão nos dois modos ───────────────────────
  insert into public.vtt_walls (scene_id, campaign_id, criador_id, pontos, bloqueia_movimento)
  select v_nova.id, campaign_id, v_uid, pontos, bloqueia_movimento
    from public.vtt_walls where scene_id = p_scene_id;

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

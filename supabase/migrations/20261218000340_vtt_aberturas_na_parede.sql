-- =====================================================================
-- Aberturas nas paredes: porta, janela e grade
--
-- Uma abertura vive NUM segmento de UMA parede: `segmento` é o índice do
-- trecho (entre o ponto i e o i+1), `t` é onde fica o centro dela nesse
-- trecho (0 a 1) e `largura_m` é a largura em metros. Apagar a parede
-- apaga as aberturas junto.
--
-- Só a porta tem estado (aberta, fechada, trancada, secreta). Para o
-- aviso de movimento, só a porta ABERTA deixa passar; janela e grade
-- não. A visão vem na fase seguinte.
-- =====================================================================
begin;

create table public.vtt_wall_openings (
  id uuid primary key default gen_random_uuid(),
  wall_id uuid not null references public.vtt_walls(id) on delete cascade,
  scene_id uuid not null,
  campaign_id uuid not null,
  tipo text not null check (tipo in ('porta', 'janela', 'grade')), -- grade saiu em 20261218000702
  segmento integer not null check (segmento >= 0),
  t double precision not null check (t >= 0 and t <= 1),
  largura_m double precision not null check (largura_m >= 0.25 and largura_m <= 50),
  estado text check (estado in ('aberta', 'fechada', 'trancada', 'secreta')),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  constraint vtt_wall_openings_estado check ((tipo = 'porta') = (estado is not null)),
  constraint vtt_wall_openings_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
create index vtt_wall_openings_scene_idx on public.vtt_wall_openings (scene_id, created_at);
create index vtt_wall_openings_wall_idx on public.vtt_wall_openings (wall_id);

create function public.vtt_validar_abertura() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_parede public.vtt_walls;
begin
  if tg_op = 'UPDATE' and (new.wall_id <> old.wall_id or new.scene_id <> old.scene_id
    or new.campaign_id <> old.campaign_id or new.tipo <> old.tipo) then
    raise exception 'Uma abertura não muda de parede nem de tipo.' using errcode = '42501';
  end if;
  select * into v_parede from public.vtt_walls where id = new.wall_id;
  if v_parede.id is null or v_parede.scene_id <> new.scene_id or v_parede.campaign_id <> new.campaign_id then
    raise exception 'A abertura precisa estar numa parede desta cena.' using errcode = 'check_violation';
  end if;
  if new.segmento >= jsonb_array_length(v_parede.pontos) - 1 then
    raise exception 'Trecho da parede inexistente.' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
  else
    perform pg_advisory_xact_lock(hashtextextended('vtt_wall_openings:' || new.scene_id::text, 0));
    if (select count(*) from public.vtt_wall_openings where scene_id = new.scene_id) >= 2000 then
      raise exception 'Esta cena atingiu o limite de 2000 aberturas.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger vtt_validar_abertura before insert or update on public.vtt_wall_openings
  for each row execute function public.vtt_validar_abertura();

alter table public.vtt_wall_openings enable row level security;
revoke all on public.vtt_wall_openings from anon, authenticated;
grant select, insert, delete on public.vtt_wall_openings to authenticated;
grant update (t, largura_m, estado) on public.vtt_wall_openings to authenticated;

create policy vtt_wall_openings_select on public.vtt_wall_openings for select to authenticated
  using (public.vtt_pode_ver_cena(scene_id));
create policy vtt_wall_openings_insert on public.vtt_wall_openings for insert to authenticated
  with check (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id));
create policy vtt_wall_openings_update on public.vtt_wall_openings for update to authenticated
  using (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id))
  with check (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id));
create policy vtt_wall_openings_delete on public.vtt_wall_openings for delete to authenticated
  using (public.is_campaign_owner(campaign_id) and public.vtt_pode_interagir_cena(scene_id));

create trigger vtt_congela_vtt_wall_openings before insert or update or delete on public.vtt_wall_openings
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

-- Mesmo canal das paredes: quem recebe relê paredes e aberturas juntas.
create function public.vtt_avisar_aberturas_alteradas() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_linha public.vtt_wall_openings;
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
create trigger vtt_avisar_aberturas_alteradas after insert or update or delete on public.vtt_wall_openings
  for each row execute function public.vtt_avisar_aberturas_alteradas();

comment on table public.vtt_wall_openings is
  'Portas, janelas e grades presas num trecho de parede (segmento, t do centro, largura em metros). Só a porta aberta deixa passar no aviso de movimento.';

-- A duplicação copia as aberturas apontando para as paredes NOVAS.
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

  -- ── Paredes e aberturas: são cenário, vão nos dois modos ───────────
  with origem as (
    select w.*, gen_random_uuid() as novo_id
      from public.vtt_walls w where w.scene_id = p_scene_id
  ), inseridas as (
    insert into public.vtt_walls (id, scene_id, campaign_id, criador_id, pontos, bloqueia_movimento)
    select novo_id, v_nova.id, campaign_id, v_uid, pontos, bloqueia_movimento from origem
    returning id
  )
  select coalesce(jsonb_object_agg(origem.id::text, origem.novo_id::text), '{}'::jsonb)
    into v_map_par
    from origem;

  insert into public.vtt_wall_openings (wall_id, scene_id, campaign_id, tipo, segmento, t, largura_m, estado)
  select (v_map_par ->> a.wall_id::text)::uuid, v_nova.id, a.campaign_id, a.tipo, a.segmento, a.t, a.largura_m, a.estado
    from public.vtt_wall_openings a where a.scene_id = p_scene_id;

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

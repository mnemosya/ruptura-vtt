-- Os PV dos PN ficam escondidos dos jogadores.
--
-- 1. O narrador escolhe, por token, mostrar a barra de um PN (`pv_publico`,
--    desligado por padrão). Vai só o tamanho da barra, nunca o número.
-- 2. A Vitalista vê os PV dos aliados, não os dos inimigos (Triagem de Combate).
-- 3. O Assassino de Rank C em diante sabe se a presa que está Sangrando por
--    causa dele está com metade dos PV máximos ou menos (Caça Persistente).
--    Quem causou o Sangrando está no combate da cena: `estado.condDe`.
-- 4. A Terapeuta vê os PE dos aliados, não os dos inimigos (Leitura de Desgaste).

begin;

create or replace function public.vtt_e_presa_de_quem_ve(p_token_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.vtt_tokens t
    join public.vtt_turn_tracks trilha on trilha.scene_id = t.scene_id
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(trilha.estado -> 'participantes') = 'array' then trilha.estado -> 'participantes' else '[]'::jsonb end
    ) p
    join public.vtt_tokens dono on dono.scene_id = t.scene_id and dono.id::text = p -> 'estado' -> 'condDe' ->> 'sangrando'
    join public.characters c on c.id = dono.character_id and c.campaign_id = t.campaign_id
    where t.id = p_token_id
      and p ->> 'id' = t.id::text
      and coalesce(p -> 'estado' -> 'cond' ->> 'sangrando', '0') <> '0'
      and c.owner_id = auth.uid()
      and c.archived_at is null
      and c.payload -> 'progressao' ->> 'subclasse_id' = 'assassino'
      and c.payload -> 'progressao' ->> 'ranking' in ('C', 'B', 'A', 'S', 'S+')
  );
$$;
revoke all on function public.vtt_e_presa_de_quem_ve(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.read_vtt_scene_tokens(p_scene_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_scene public.vtt_scenes;
  v_rules jsonb;
  v_result jsonb := '[]'::jsonb;
  v_token public.vtt_tokens;
  v_character jsonb;
  v_control boolean;
  v_pv_max integer;
  v_pv integer;
  v_pe_max integer;
  v_pe integer;
  v_conditions jsonb;
  v_vitalista boolean;
  v_ve_pv boolean;
  v_ve_pe boolean;
  v_mostra_pv boolean;
  v_presa boolean;
  v_cheio integer;
  v_atual integer;
  v_terapeuta boolean;
begin
  select * into v_scene from public.vtt_scenes where id = p_scene_id;
  if v_scene is null or not public.vtt_pode_ver_cena(p_scene_id) then
    raise exception 'Cena não encontrada ou sem acesso.' using errcode = 'insufficient_privilege';
  end if;
  select payload into v_rules from public.content_documents
  where content_type = 'character_rule' and slug = 'regras_personagem' and status = 'published'
  limit 1;
  v_vitalista := public.vtt_tem_subclasse_na_campanha(v_scene.campaign_id, 'vitalista');
  v_terapeuta := public.vtt_tem_subclasse_na_campanha(v_scene.campaign_id, 'terapeuta');

  for v_token in
    select * from public.vtt_tokens
    where scene_id = p_scene_id and (visivel or public.is_campaign_owner(campaign_id))
    order by created_at, id
  loop
    v_control := public.can_move_vtt_token(v_token.id);
    -- Triagem de Combate: a Vitalista conhece os PV dos aliados, não os de todos.
    v_ve_pv := v_control or (v_vitalista and v_token.lado = 'pj');
    -- Leitura de Desgaste: a Terapeuta, os PE dos aliados.
    v_ve_pe := v_control or (v_terapeuta and v_token.lado = 'pj');
    -- Para os outros, a barra de um PN só com a chave do narrador, e sem o número.
    v_mostra_pv := not v_ve_pv and v_token.lado <> 'pj' and v_token.pv_publico;
    v_presa := not v_ve_pv and public.vtt_e_presa_de_quem_ve(v_token.id);
    v_cheio := null;
    v_atual := null;
    v_character := null;
    v_pv := null;
    v_pv_max := null;
    v_pe := null;
    v_pe_max := null;
    v_conditions := '[]'::jsonb;
    if v_token.character_id is not null then
      select payload into v_character from public.characters where id = v_token.character_id and campaign_id = v_token.campaign_id;
      if v_character is not null and (v_ve_pv or v_mostra_pv or v_presa) then
        v_cheio := public.vtt_hud_derived(v_character, coalesce(v_rules, '{}'::jsonb), 'pv_max');
        v_atual := coalesce((v_character -> 'recursos_atuais' ->> 'pv')::integer, v_cheio);
      end if;
      if v_character is not null and (v_ve_pe) then
        v_pe_max := public.vtt_hud_derived(v_character, coalesce(v_rules, '{}'::jsonb), 'pe_max');
        v_pe := coalesce((v_character -> 'recursos_atuais' ->> 'pe')::integer, v_pe_max);
      end if;
      if v_control and v_character is not null then
        select coalesce(jsonb_agg(coalesce(item ->> 'conditionId', item ->> 'nome')), '[]'::jsonb)
          into v_conditions
        from jsonb_array_elements(coalesce(v_character -> 'condicoes_ativas', '[]'::jsonb)) item
        where coalesce(item ->> 'ativa', 'true') <> 'false';
      end if;
    else
      v_cheio := v_token.pv_max;
      v_atual := v_token.pv_atual;
      if v_ve_pe then
        v_pe := v_token.pe_atual;
        v_pe_max := v_token.pe_max;
      end if;
      if v_control then v_conditions := to_jsonb(v_token.condicoes); end if;
    end if;

    if v_ve_pv then
      v_pv := v_atual;
      v_pv_max := v_cheio;
    end if;

    v_result := v_result || jsonb_build_array(jsonb_build_object(
      'id', v_token.id,
      'scene_id', v_token.scene_id,
      'character_id', case when v_control then v_token.character_id else null end,
      'nome', v_token.nome,
      'sigla', v_token.sigla,
      'lado', v_token.lado,
      'vertente', v_token.vertente,
      'q', v_token.q,
      'r', v_token.r,
      'tamanho', v_token.tamanho,
      'orientacao', v_token.orientacao,
      'direcao', v_token.direcao,
      'pegada_personalizada', v_token.pegada_personalizada,
      'bloqueado', v_token.bloqueado,
      'visivel', v_token.visivel, 'visibilidade', to_jsonb(v_token.visibilidade),
      'retrato_url', v_token.retrato_url,
      -- 0102: o arquivo próprio. O cliente assina; ver o cabeçalho.
      -- O próprio, cru: é ele que o botão de remover opera.
      'retrato_image_id', v_token.retrato_image_id,
      -- O que se desenha, com a herança da ficha resolvida (0105).
      'retrato_efetivo_id', vtt_token_imagem_efetiva(
        v_token.retrato_image_id, v_token.retrato_url, v_token.character_id),
      'pv_atual', v_pv,
      'pv_max', v_pv_max,
      -- Só o tamanho da barra, de 0 a 1. Quem não caiu nunca lê zero.
      'pv_parte', case when v_mostra_pv and v_cheio > 0 and v_atual is not null then
        case when v_atual <= 0 then 0 else greatest(0.01, least(1, round(v_atual::numeric / v_cheio, 2))) end end,
      -- Caça Persistente: metade dos PV máximos ou menos?
      'pv_metade', case when v_presa and v_cheio > 0 and v_atual is not null then v_atual * 2 <= v_cheio end,
      'pe_atual', v_pe,
      'pe_max', v_pe_max,
      'condicoes', v_conditions,
      'pv_publico', case when v_control then v_token.pv_publico else null end,
      'pe_publico', case when v_control then v_token.pe_publico else null end,
      'mana_publica', case when v_control then v_token.mana_publica else null end,
      'pode_controlar', v_control,
      -- Deslocamento sub-célula (0094): só desenho. Vai pra todo mundo,
      -- porque é onde o token aparece — esconder isso mostraria o token
      -- no centro do hex pra uns e onde ele foi solto pra outros.
      -- Moldura, cor e brilho escolhidos na ficha (payload `token_moldura`).
      -- É desenho, como o retrato: vai pra todo mundo.
      'estilo_token', case when v_character is not null then v_character -> 'token_moldura' else null end,
      'offset_q', v_token.offset_q,
      'offset_r', v_token.offset_r,
      'revision', v_token.revision
    ));
  end loop;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.read_vtt_token_hud(p_token_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_token public.vtt_tokens;
  v_character public.characters;
  v_rules jsonb;
  v_control boolean;
  v_ve_pv boolean;
  v_ve_pe boolean;
  v_resources jsonb := '{}'::jsonb;
  v_max integer;
  v_current integer;
begin
  select * into v_token from public.vtt_tokens where id = p_token_id;
  if v_token is null
     or not public.is_campaign_member(v_token.campaign_id)
     or (not v_token.visivel and not public.is_campaign_owner(v_token.campaign_id)) then
    return null;
  end if;
  if not public.vtt_pode_interagir_cena(v_token.scene_id) then
    return null;
  end if;

  v_control := public.can_move_vtt_token(v_token.id);
  if not v_control and not public.vtt_light_ponto_visivel(v_token.scene_id, v_token.q, v_token.r) then
    return null;
  end if;
  -- Triagem de Combate: só os aliados.
  v_ve_pv := v_control or (v_token.lado = 'pj' and public.vtt_tem_subclasse_na_campanha(v_token.campaign_id, 'vitalista'));
  v_ve_pe := v_control or (v_token.lado = 'pj' and public.vtt_tem_subclasse_na_campanha(v_token.campaign_id, 'terapeuta'));
  select payload into v_rules from public.content_documents
  where content_type = 'character_rule' and slug = 'regras_personagem' and status = 'published'
  limit 1;
  if v_token.character_id is not null then
    select * into v_character from public.characters
    where id = v_token.character_id and campaign_id = v_token.campaign_id and archived_at is null;
  end if;

  if v_character.id is not null then
    if v_ve_pv then
      v_max := public.vtt_hud_derived(v_character.payload, coalesce(v_rules, '{}'::jsonb), 'pv_max');
      v_current := coalesce((v_character.payload -> 'recursos_atuais' ->> 'pv')::integer, v_max);
      v_resources := v_resources || jsonb_build_object('pv', jsonb_build_object('atual', v_current, 'max', v_max));
    end if;
    if v_ve_pe then
      v_max := public.vtt_hud_derived(v_character.payload, coalesce(v_rules, '{}'::jsonb), 'pe_max');
      v_current := coalesce((v_character.payload -> 'recursos_atuais' ->> 'pe')::integer, v_max);
      v_resources := v_resources || jsonb_build_object('pe', jsonb_build_object('atual', v_current, 'max', v_max));
    end if;
    if v_control or v_token.mana_publica then
      v_max := public.vtt_hud_derived(v_character.payload, coalesce(v_rules, '{}'::jsonb), 'mana_max');
      v_current := coalesce((v_character.payload -> 'recursos_atuais' ->> 'mana')::integer, v_max);
      v_resources := v_resources || jsonb_build_object('mana', jsonb_build_object('atual', v_current, 'max', v_max));
    end if;
  elsif v_token.character_id is null then
    if v_ve_pv and v_token.pv_atual is not null and v_token.pv_max is not null then
      v_resources := v_resources || jsonb_build_object('pv', jsonb_build_object('atual', v_token.pv_atual, 'max', v_token.pv_max));
    end if;
    if v_ve_pe and v_token.pe_atual is not null and v_token.pe_max is not null then
      v_resources := v_resources || jsonb_build_object('pe', jsonb_build_object('atual', v_token.pe_atual, 'max', v_token.pe_max));
    end if;
    if (v_control or v_token.mana_publica) and v_token.mana_atual is not null and v_token.mana_max is not null then
      v_resources := v_resources || jsonb_build_object('mana', jsonb_build_object('atual', v_token.mana_atual, 'max', v_token.mana_max));
    end if;
  end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'tokenId', v_token.id,
    'sceneId', v_token.scene_id,
    'campaignId', v_token.campaign_id,
    'name', v_token.nome,
    'initials', v_token.sigla,
    'imageUrl', v_token.retrato_url,
    'canControl', v_control,
    'characterId', case when v_control then v_token.character_id else null end,
    'character', case when v_control and v_character.id is not null then v_character.payload else null end,
    'characterUpdatedAt', case when v_control and v_character.id is not null then v_character.updated_at else null end,
    'resources', v_resources,
    'visibility', case when v_control then jsonb_build_object(
      'pv', v_token.pv_publico,
      'pe', v_token.pe_publico,
      'mana', v_token.mana_publica
    ) else null end,
    'tokenConditions', case when v_control and v_token.character_id is null then to_jsonb(v_token.condicoes) else null end,
    'tokenRevision', v_token.revision
  ));
end;
$function$;

commit;

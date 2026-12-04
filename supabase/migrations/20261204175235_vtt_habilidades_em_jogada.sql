-- Efeitos de classe ganham um snapshot no workflow que alteram.
-- As funções internas só são acessíveis pelas RPCs de domínio.
create function public.vtt_lock_class_actor(p_campaign uuid, p_actor uuid)
returns public.characters language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_actor public.characters;
begin
  if v_uid is null or not public.is_campaign_member(p_campaign, v_uid) or not (
    public.is_character_controller_for(p_actor, p_campaign, v_uid) or public.is_campaign_owner(p_campaign, v_uid)
  ) then
    raise exception 'Você não controla este personagem nesta mesa.' using errcode = '42501';
  end if;
  select * into v_actor from public.characters
    where id = p_actor and campaign_id = p_campaign and archived_at is null for update;
  if v_actor.id is null then
    raise exception 'Personagem indisponível.' using errcode = '23514';
  end if;
  return v_actor;
end;
$$;
revoke all on function public.vtt_lock_class_actor(uuid, uuid) from public, anon, authenticated;

create function public.vtt_class_turn_round(p_campaign uuid, p_token text, p_fallback integer)
returns integer language sql stable set search_path = '' as $$
  select coalesce((select (t.estado ->> 'rodada')::integer from public.vtt_turn_tracks t
    where t.campaign_id = p_campaign and t.scene_id = coalesce(
      (select token.scene_id from public.vtt_tokens token where token.id::text = p_token and token.campaign_id = p_campaign),
      public.vtt_minha_cena(p_campaign)
    )), p_fallback);
$$;
revoke all on function public.vtt_class_turn_round(uuid, text, integer) from public, anon, authenticated;

create function public.vtt_read_class_state(p_payload jsonb, p_scene integer, p_round integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_class text := p_payload #>> '{progressao,classe_id}';
  v_sub text := p_payload #>> '{progressao,subclasse_id}';
  v_rank text := p_payload #>> '{progressao,ranking}';
  v_all jsonb := p_payload #> '{metadados,classe_v12}';
  v_state jsonb := coalesce(nullif(v_all -> v_class, 'null'::jsonb), nullif(v_all -> v_sub, 'null'::jsonb), '{}'::jsonb);
  v_uses jsonb := coalesce(nullif(v_state -> 'uses', 'null'::jsonb), '{}'::jsonb);
  v_anchor_max integer := case when v_rank in ('S','S+') then 3 when v_rank in ('B','A') then 2 else 1 end;
begin
  if coalesce((v_state ->> 'scene')::integer, p_scene) <> p_scene then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_uses
      from jsonb_each(v_uses) where key like 'operation:%' or key like 'day:%';
    v_state := (v_state - 'undo' - 'pilha') || jsonb_build_object('active', '{}'::jsonb, 'focus', '[]'::jsonb);
    if v_class = 'combatente' then v_state := v_state - 'marcas'; end if;
    if v_class = 'vanguarda' then v_state := (v_state - 'vanguarda') || jsonb_build_object('resource', 0); end if;
    if v_class = 'infiltrador' then v_state := v_state || jsonb_build_object('resource', case when v_rank in ('S','S+') then 2 else 0 end); end if;
  end if;
  if coalesce((v_state ->> 'round')::integer, p_round) <> p_round then
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into v_uses
      from jsonb_each(v_uses) where key not like 'round:%';
    v_state := v_state - 'undo';
    if v_class = 'ancora' then v_state := v_state || jsonb_build_object('resource', v_anchor_max); end if;
  end if;
  return jsonb_build_object('resource', case v_class when 'ancora' then v_anchor_max when 'combatente' then 4
    when 'infiltrador' then case when v_rank in ('S','S+') then 2 else 0 end else 0 end)
    || v_state || jsonb_build_object('scene', p_scene, 'round', p_round, 'uses', v_uses);
end;
$$;
revoke all on function public.vtt_read_class_state(jsonb, integer, integer) from public, anon, authenticated;

create function public.vtt_write_class_state(p_payload jsonb, p_state jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_set(p_payload, '{metadados}',
    coalesce(nullif(p_payload -> 'metadados', 'null'::jsonb), '{}'::jsonb) || jsonb_build_object(
      'classe_v12', coalesce(nullif(p_payload #> '{metadados,classe_v12}', 'null'::jsonb), '{}'::jsonb)
        || jsonb_build_object(p_payload #>> '{progressao,classe_id}', p_state - 'undo' - 'pilha')
    ));
$$;
revoke all on function public.vtt_write_class_state(jsonb, jsonb) from public, anon, authenticated;

create function public.vtt_classify_margin(p_margin integer)
returns text language sql immutable strict set search_path = '' as $$
  select case when p_margin >= 7 then 'sucesso_critico'
    when p_margin >= 3 then 'sucesso_padrao' when p_margin >= 0 then 'sucesso_limitado'
    when p_margin >= -2 then 'falha_limitada' when p_margin >= -6 then 'falha_padrao' else 'falha_critica' end;
$$;
revoke all on function public.vtt_classify_margin(integer) from public, anon, authenticated;

create function public.vtt_apply_test_increment(p_roll jsonb, p_total integer, p_bonus_margin integer)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_opponent integer := (p_roll ->> 'oponenteResultado')::integer;
  v_dc integer := coalesce(v_opponent, (p_roll ->> 'cd')::integer);
  v_margin integer := p_total - v_dc + p_bonus_margin;
  v_tie text := case when v_opponent is not null and v_margin = 0 then p_roll ->> 'oponenteIniciou' end;
  v_success boolean := v_margin >= 0 and v_tie is distinct from 'oponente';
begin
  return p_roll || jsonb_build_object(
    'total', p_total, 'margem', v_margin, 'sucesso', case when v_dc is not null then v_success end,
    'empate', v_tie, 'classificacaoMargem', case when v_tie is distinct from 'oponente' then public.vtt_classify_margin(v_margin) end,
    'margemRotulo', null
  );
end;
$$;
revoke all on function public.vtt_apply_test_increment(jsonb, integer, integer) from public, anon, authenticated;

-- A revisão mais recente é conferida também na trava de Aplicar dano.
-- Assim o clique de um narrador com o card desatualizado não ignora uma habilidade.
create function public.vtt_lock_class_damage_step()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.step <> 'aplicar_dano' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.campaign_id::text || ':habilidade:' || new.workflow_id, 0));
  if exists (
    select 1 from public.table_logs l
      where l.campaign_id = new.campaign_id and l.deleted_at is null
        and l.type = 'attack_resolved' and l.payload ->> 'workflowId' = new.workflow_id
        and l.payload ? 'revisaoClasse' and l.id <> new.log_id
        and (l.created_at, l.id) > (select created_at, id from public.table_logs where id = new.log_id)
  ) then
    raise exception 'Este ataque mudou. Atualize o card antes de aplicar o dano.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.vtt_lock_class_damage_step() from public, anon, authenticated;
create trigger vtt_lock_class_damage_step before insert on public.campaign_workflow_steps
  for each row execute function public.vtt_lock_class_damage_step();

-- Cancelar um turno também remove agindoId. Só a conclusão altera a
-- janela em que o participante agiu, o gasto de PA ou o estado de fim.
create function public.vtt_expire_compromised_region()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_token text := old.estado ->> 'agindoId';
  v_before jsonb;
  v_after jsonb;
  v_character text;
  v_path text[];
begin
  if v_token is null or v_token is not distinct from new.estado ->> 'agindoId' then return new; end if;
  select p into v_before from jsonb_array_elements(old.estado -> 'participantes') p where p ->> 'id' = v_token;
  select p into v_after from jsonb_array_elements(new.estado -> 'participantes') p where p ->> 'id' = v_token;
  if v_after is null or (v_before -> 'agiuEm' is not distinct from v_after -> 'agiuEm'
    and v_before -> 'paGasto' is not distinct from v_after -> 'paGasto'
    and v_before -> 'encerrou' is not distinct from v_after -> 'encerrou') then return new; end if;
  select character_id::text into v_character from public.vtt_tokens where id::text = v_token and scene_id = new.scene_id;
  if v_character is null then return new; end if;
  v_path := array['metadados','classe_v12','combatente','marcas',v_character];
  update public.characters c set payload = jsonb_set(c.payload, v_path,
    case when c.payload #>> (v_path || 'compTurnoEmCurso'::text) = 'true'
      then (c.payload #> v_path) - 'compTurnoEmCurso'
      else (c.payload #> v_path) || jsonb_build_object('comp', false) end)
    where c.campaign_id = new.campaign_id and c.archived_at is null
      and c.payload #>> (v_path || 'comp'::text) = 'true'
      and c.payload #>> (v_path || 'compToken'::text) = v_token;
  return new;
end;
$$;
revoke all on function public.vtt_expire_compromised_region() from public, anon, authenticated;
create trigger vtt_expire_compromised_region after update of estado on public.vtt_turn_tracks
  for each row execute function public.vtt_expire_compromised_region();

create function public.vtt_apply_class_card_effect(
  p_campaign uuid, p_actor uuid, p_log uuid, p_ability text, p_die_index integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_actor public.characters;
  v_log public.table_logs;
  v_new public.table_logs;
  v_state jsonb;
  v_uses jsonb;
  v_p jsonb;
  v_name text;
  v_detail text;
  v_key text;
  v_class text;
  v_sub text;
  v_rank text;
  v_scene integer;
  v_round integer;
  v_root text;
  v_target text;
  v_region text;
  v_mark jsonb;
  v_dice jsonb;
  v_extra jsonb;
  v_die jsonb;
  v_count integer;
  v_index integer;
  v_sides integer;
  v_before integer;
  v_roll integer;
  v_delta integer;
  v_mod integer;
  v_total integer;
  v_available integer;
  v_centro boolean;
  v_i integer;
  v_note jsonb;
  v_damage integer;
begin
  if v_uid is null or not public.is_campaign_member(p_campaign, v_uid) then
    raise exception 'Você não tem acesso a esta mesa.' using errcode = '42501';
  end if;
  select * into v_log from public.table_logs where id = p_log and campaign_id = p_campaign and deleted_at is null
    and (visibility = 'public' or (visibility = 'private' and created_by_user_id = v_uid)
      or (visibility = 'gm' and public.is_campaign_owner(p_campaign, v_uid)));
  if v_log.id is null or v_log.type not in ('rolagem_pericia', 'attack_resolved') then
    raise exception 'Escolha um teste ou ataque disponível.' using errcode = '23514';
  end if;
  v_p := v_log.payload;
  if v_log.type = 'attack_resolved' and v_p ->> 'source' is distinct from 'vtt_ataque_contestado' then
    raise exception 'Este ataque não usa o fluxo de dano da mesa.' using errcode = '23514';
  end if;

  v_root := coalesce(v_p ->> 'rolagemRaizClasse', v_p ->> 'workflowId', v_log.id::text);
  perform pg_advisory_xact_lock(hashtextextended(p_campaign::text || ':habilidade:' || v_root, 0));
  if exists (select 1 from public.table_logs l where l.campaign_id = p_campaign and l.deleted_at is null
      and ((l.type = 'rolagem_pericia' and l.payload ->> 'rolagemRaizClasse' = v_root)
        or (l.type in ('attack_resolved','attack_damage_applied') and l.payload ->> 'workflowId' = v_root))
      and (l.created_at, l.id) > (v_log.created_at, v_log.id))
     or exists (select 1 from public.campaign_workflow_steps where campaign_id = p_campaign
       and workflow_id = v_root and step = 'aplicar_dano') then
    raise exception 'A jogada avançou. Abra a versão atual do card.' using errcode = '23514';
  end if;

  select current_scene, current_round into v_scene, v_round from public.campaigns where id = p_campaign for share;
  v_actor := public.vtt_lock_class_actor(p_campaign, p_actor);
  v_round := public.vtt_class_turn_round(p_campaign, v_p ->> 'actorTokenId',
    greatest(v_round, coalesce((v_actor.payload ->> 'current_round')::integer, 1)));
  v_class := v_actor.payload #>> '{progressao,classe_id}';
  v_sub := v_actor.payload #>> '{progressao,subclasse_id}';
  v_rank := v_actor.payload #>> '{progressao,ranking}';
  v_state := public.vtt_read_class_state(v_actor.payload, v_scene, v_round);
  v_uses := v_state -> 'uses';
  v_available := (v_state ->> 'resource')::integer;
  v_target := v_p ->> 'alvoCharacterId';
  v_region := v_p ->> 'regiao';

  if p_ability in ('ajustar', 'conter', 'brecha_margem') then
    if v_log.type <> 'rolagem_pericia' or (v_p ->> 'regra') is distinct from '1d10'
       or v_log.character_id is null or v_p ->> 'total' is null then
      raise exception 'Escolha um teste de atributo ou perícia.' using errcode = '23514';
    end if;
    if (select l.payload ->> 'acao' from public.table_logs l
      where l.campaign_id = p_campaign and l.deleted_at is null and l.type = 'sobrecarga_troca'
        and l.payload ->> 'rolagemId' in (v_root, v_log.id::text)
      order by l.created_at desc, l.id desc limit 1) = 'usar' then
      raise exception 'A rolagem está usando o Dado de Sobrecarga.' using errcode = '23514';
    end if;
    v_total := (v_p ->> 'total')::integer;
    v_mod := coalesce((v_p ->> 'modificador')::integer, 0);
    if p_ability in ('ajustar', 'conter') then
      if v_class is distinct from 'ancora' or v_available < 1 or p_actor = v_log.character_id or
         (not coalesce(v_rank in ('S','S+'), false) and not coalesce((v_state -> 'focus') ? v_log.character_id::text, false)) then
        raise exception 'É necessário ser Âncora, ter uma Intervenção e agir sobre o teste de um Foco.' using errcode = '23514';
      end if;
      if v_p ? 'intervencaoClasse' then raise exception 'Este teste já recebeu uma Intervenção.' using errcode = '23514'; end if;
      if v_rank not in ('S','S+') then
        v_key := 'round:intervencao:' || v_log.character_id;
        if v_uses ? v_key then raise exception 'Este Foco já recebeu uma Intervenção nesta rodada.' using errcode = '23514'; end if;
      end if;
      if p_ability = 'ajustar' then
        v_name := 'Ajustar'; v_detail := '+1 no resultado';
        v_p := public.vtt_apply_test_increment(v_p || jsonb_build_object('modificador', v_mod + 1), v_total + 1, coalesce((v_p ->> 'bonusMargemClasse')::integer, 0));
      else
        if not coalesce((v_p ->> 'classificacaoMargem') in ('falha_padrao','falha_critica'), false) then
          raise exception 'Conter a Consequência exige uma falha padrão ou crítica.' using errcode = '23514';
        end if;
        v_name := 'Conter a Consequência';
        v_detail := case when v_p ->> 'classificacaoMargem' = 'falha_critica' then 'Consequência de falha padrão' else 'Consequência de falha limitada' end;
        v_p := v_p || jsonb_build_object('consequenciaClasse', v_detail);
      end if;
      v_p := v_p || jsonb_build_object('intervencaoClasse', p_ability);
    else
      if v_class is distinct from 'infiltrador' or v_available < 1 or v_log.character_id <> p_actor or v_p ? 'brechaClasse'
         or coalesce(v_p ->> 'intencaoTipo', '') in ('ATAQUE','DEFESA')
         or v_p ->> 'sucesso' is distinct from 'true' then
        raise exception 'Use uma Brecha sobre um sucesso seu de infiltração que ainda não recebeu Brecha.' using errcode = '23514';
      end if;
      v_name := 'Brecha'; v_detail := '+2 na margem';
      v_p := public.vtt_apply_test_increment(v_p || jsonb_build_object('brechaClasse', 'margem', 'bonusMargemClasse', 2), v_total, 2);
    end if;
    v_state := v_state || jsonb_build_object('resource', v_available - 1);
    v_p := v_p || jsonb_build_object('rolagemRaizClasse', v_root);
  else
    if v_log.type <> 'attack_resolved' or v_p ->> 'acertou' is distinct from 'true'
       or v_p ->> 'dano' is null or v_p ->> 'danoAplicado' = 'true' then
      raise exception 'Escolha um ataque que acertou e ainda tem dano a aplicar.' using errcode = '23514';
    end if;
    if p_ability in ('absorver_impacto','negar_a_dor') then
      if v_target is distinct from p_actor::text or v_class is distinct from 'vanguarda' or
         v_p ? 'reducaoClasse' or (v_p ->> 'dano')::integer <= 0 then
        raise exception 'Esta redução só pode ser declarada para um ataque contra você.' using errcode = '23514';
      end if;
      v_centro := coalesce((v_state #>> '{vanguarda,centro}')::integer, -1) = v_round;
      if p_ability = 'absorver_impacto' then
        if v_sub is distinct from 'colosso' or not coalesce(v_rank in ('E','D','C','B','A','S','S+'), false) or
           (not v_centro and (v_available < 1 or v_uses ? 'round:absorver')) then
          raise exception 'Absorver Impacto está indisponível nesta rodada.' using errcode = '23514';
        end if;
        v_name := 'Absorver Impacto';
      else
        if v_sub is distinct from 'berserker' or not coalesce(v_rank in ('C','B','A','S','S+'), false) or
           coalesce(v_state #>> '{vanguarda,furia}', 'false') <> 'true' or v_available < 2 or v_uses ? 'scene:negar' then
          raise exception 'Negar a Dor exige Fúria, 2 Ímpetos e um uso disponível na cena.' using errcode = '23514';
        end if;
        v_name := 'Negar a Dor';
      end if;
      -- A reserva é consumida quando a proteção realmente reduz a perda de PV.
      v_detail := 'Declarada para a aplicação do dano';
      v_p := v_p || jsonb_build_object('reducaoClasse', p_ability);
    else
      if (v_p ->> 'atacanteCharacterId') is distinct from p_actor::text then
        raise exception 'Só o atacante usa esta habilidade neste card.' using errcode = '42501';
      end if;
      v_extra := coalesce(v_p -> 'dadosDanoClasse', '[]'::jsonb);
      case p_ability
        when 'golpe_preciso' then
          if v_class is distinct from 'cacador' or v_sub is distinct from 'assassino'
             or not coalesce(v_rank in ('E','D','C','B','A','S','S+'), false) then
            raise exception 'Golpe Preciso está indisponível para esta ficha.' using errcode = '23514';
          end if;
          v_key := 'round:preciso'; v_name := 'Golpe Preciso';
          v_count := case when v_rank in ('A','S','S+') then 3 when v_rank in ('C','B') then 2 else 1 end;
          v_delta := 0;
          for v_i in 1..v_count loop
            v_roll := 1 + floor(random() * 4)::integer;
            v_extra := v_extra || jsonb_build_object('valor', v_roll, 'faces', 4, 'origem', v_name);
            v_delta := v_delta + v_roll;
          end loop;
          v_detail := format('+%s de dano (%sd4)', v_delta, v_count);
        when 'rerrolar_dano' then
          if v_class is distinct from 'combatente' or v_sub is distinct from 'brutalista'
             or not coalesce(v_rank in ('E','D','C','B','A','S','S+'), false) then
            raise exception 'Rerrolar Dano está indisponível para esta ficha.' using errcode = '23514';
          end if;
          v_key := 'round:maoPesada'; v_name := 'Rerrolar Dano';
          v_dice := coalesce(v_p -> 'dadosDano', '[]'::jsonb);
          v_count := jsonb_array_length(v_dice);
          if p_die_index is null or p_die_index < 0 or p_die_index >= v_count + jsonb_array_length(v_extra) then
            raise exception 'Escolha um dado real deste ataque.' using errcode = '23514';
          end if;
          if p_die_index < v_count then
            v_sides := (substring(regexp_replace(v_p ->> 'danoFormula', '\s', '', 'g') from '^[0-9]+[dD]([0-9]+)'))::integer;
            v_before := (v_dice ->> p_die_index)::integer;
          else
            v_index := p_die_index - v_count;
            v_die := v_extra -> v_index;
            v_sides := (v_die ->> 'faces')::integer;
            v_before := (v_die ->> 'valor')::integer;
          end if;
          if v_sides is null or v_before is null or v_sides not between 2 and 100 or v_before not between 1 and v_sides then
            raise exception 'O dado original não está registrado.' using errcode = '23514';
          end if;
          v_roll := 1 + floor(random() * v_sides)::integer;
          v_delta := greatest(v_before, v_roll) - v_before;
          if p_die_index < v_count then
            v_dice := jsonb_set(v_dice, array[p_die_index::text], to_jsonb(v_before + v_delta));
            v_p := jsonb_set(v_p, '{dadosDano}', v_dice);
            if v_p ->> 'faixaMargem' = 'critical' and p_die_index = v_count - 1 then
              v_p := v_p || jsonb_build_object('ajusteMargem', coalesce((v_p ->> 'ajusteMargem')::integer, 0) + v_delta);
            else
              select sum(face::integer) into v_damage from jsonb_array_elements_text(v_dice) with ordinality d(face, ord)
                where v_p ->> 'faixaMargem' is distinct from 'critical' or ord < v_count;
              v_damage := greatest(0, v_damage + coalesce((substring(regexp_replace(v_p ->> 'danoFormula', '\s', '', 'g') from '([+-][0-9]+)$'))::integer, 0));
              if v_p ? 'danoBrutoRolado' then v_p := v_p || jsonb_build_object('danoBrutoRolado', v_damage); end if;
            end if;
          else
            v_extra := jsonb_set(v_extra, array[v_index::text, 'valor'], to_jsonb(v_before + v_delta));
          end if;
          v_detail := format('d%s: %s e %s · ficou %s', v_sides, v_before, v_roll, greatest(v_before, v_roll));
        when 'marcar_ponto_fraco', 'comprometer_regiao' then
          if v_class is distinct from 'combatente' or v_sub is distinct from 'dissecador'
             or v_target is null or not coalesce(v_region in ('cabeca','tronco','bracos','pernas'), false)
             or not coalesce(v_rank in ('E','D','C','B','A','S','S+'), false) then
            raise exception 'É necessário acertar uma região de um personagem com o Dissecador.' using errcode = '23514';
          end if;
          v_mark := v_state #> array['marcas', v_target];
          if p_ability = 'marcar_ponto_fraco' then
            v_name := 'Marcar Ponto Fraco'; v_key := 'round:pontoFraco';
            v_mark := jsonb_build_object('regiao', v_region, 'comp', false);
            v_state := jsonb_set(v_state, '{marcas}', coalesce(v_state -> 'marcas', '{}'::jsonb) || jsonb_build_object(v_target, v_mark));
            v_detail := 'Região marcada até o fim da cena';
            v_p := v_p || jsonb_build_object('pontoFracoMarcadoNesteAtaque', true);
            v_delta := 0;
          else
            if (v_mark ->> 'regiao') is distinct from v_region or v_p ? 'pontoFracoMarcadoNesteAtaque'
               or not coalesce(v_rank in ('C','B','A','S','S+'), false) or v_available < 1 then
              raise exception 'Comprometer exige um Ponto Fraco marcado antes deste ataque e um Dado de Manobra.' using errcode = '23514';
            end if;
            v_name := 'Comprometer Região'; v_key := 'round:comprometer';
            v_sides := case when v_rank in ('S','S+') then 10 when v_rank in ('B','A') then 8 else 6 end;
            v_dice := coalesce(v_state -> 'spentDice', '[]'::jsonb);
            select min(n) into v_index from generate_series(0, 3) n where not v_dice @> jsonb_build_array(n);
            if v_index is null then raise exception 'Sem Dados de Manobra.' using errcode = '23514'; end if;
            v_roll := 1 + floor(random() * v_sides)::integer;
            v_state := v_state || jsonb_build_object('resource', v_available - 1,
              'spentDice', v_dice || to_jsonb(v_index),
              'valoresDados', jsonb_set(coalesce(v_state -> 'valoresDados','[null,null,null,null]'::jsonb), array[v_index::text], to_jsonb(v_roll)),
              'gastos', coalesce(v_state -> 'gastos','[]'::jsonb) || jsonb_build_object('idx', v_index, 'nome', v_name, 'valor', v_roll, 'texto', 'Região comprometida'));
            v_state := jsonb_set(v_state, array['marcas', v_target], v_mark || jsonb_build_object(
              'comp',true,'compRodada',v_round,'compToken',v_p ->> 'alvoTokenId',
              'compTurnoEmCurso',coalesce((select trilha.estado ->> 'agindoId' = token.id::text
                from public.vtt_tokens token join public.vtt_turn_tracks trilha on trilha.scene_id = token.scene_id
                where token.id::text = v_p ->> 'alvoTokenId' and token.campaign_id = p_campaign),false)
            ));
            v_extra := v_extra || jsonb_build_object('valor', v_roll, 'faces', v_sides, 'origem', v_name);
            v_delta := v_roll;
            v_detail := format('+%s de dano · %s até o fim do próximo turno do alvo', v_roll,
              case v_region
                when 'bracos' then '−1 em ataques e manobras com os braços atingidos'
                when 'pernas' then 'metade do deslocamento, sem deslocamento gratuito'
                when 'tronco' then 'sem recuperação de PV nem redução de dano'
                when 'cabeca' then '−1 em ações ofensivas, sem Reações ofensivas'
              end);
            v_p := v_p || jsonb_build_object('regiaoComprometida', v_region);
          end if;
        else
          raise exception 'Habilidade indisponível para este ataque.' using errcode = '22023';
      end case;
      if v_key is not null and v_uses ? v_key then raise exception 'Esta habilidade já foi usada nesta rodada.' using errcode = '23514'; end if;
      if v_p ->> 'danoBrutoRolado' is not null and v_p ->> 'ajusteMargem' is not null then
        select greatest(0, (v_p ->> 'danoBrutoRolado')::integer + (v_p ->> 'ajusteMargem')::integer)
          + coalesce(sum((d ->> 'valor')::integer), 0) into v_damage from jsonb_array_elements(v_extra) d;
      else
        v_damage := (v_p ->> 'dano')::integer + v_delta;
      end if;
      v_p := v_p || jsonb_build_object('dano', v_damage, 'dadosDanoClasse', v_extra);
    end if;
  end if;

  if v_key is not null then v_state := v_state || jsonb_build_object('uses', v_uses || jsonb_build_object(v_key, 1)); end if;
  if p_ability not in ('absorver_impacto','negar_a_dor') then
    update public.characters set payload = public.vtt_write_class_state(v_actor.payload, v_state) where id = p_actor;
  end if;
  v_note := jsonb_build_object('id',p_ability,'nome',v_name,'autor',v_actor.name,'detalhe',v_detail);
  v_p := v_p || jsonb_build_object(
    'revisaoClasse', true, 'efeitosClasse', coalesce(v_p -> 'efeitosClasse', '[]'::jsonb) || v_note
  );
  insert into public.table_logs (campaign_id, character_id, type, visibility, payload, created_by_user_id, created_at)
    values (p_campaign, v_log.character_id, v_log.type, v_log.visibility, v_p, v_log.created_by_user_id,
      greatest(clock_timestamp(), v_log.created_at + interval '1 microsecond')) returning * into v_new;
  return to_jsonb(v_new);
end;
$$;
revoke all on function public.vtt_apply_class_card_effect(uuid, uuid, uuid, text, integer) from public, anon;
grant execute on function public.vtt_apply_class_card_effect(uuid, uuid, uuid, text, integer) to authenticated;

-- Brecha de vantagem é marcada no painel ANTES de rolar. A mesma
-- transação gasta a Brecha e registra o teste, sem reaproveitar o custo.
create function public.vtt_publish_class_brecha(
  p_campaign uuid, p_actor uuid, p_visibility text, p_roll jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.characters;
  v_payload jsonb;
  v_state jsonb;
  v_roll jsonb;
  v_log public.table_logs;
  v_scene integer;
  v_round integer;
  v_resource integer;
begin
  select current_scene, current_round into v_scene, v_round from public.campaigns where id = p_campaign for share;
  v_actor := public.vtt_lock_class_actor(p_campaign, p_actor);
  v_round := public.vtt_class_turn_round(p_campaign, null,
    greatest(v_round, coalesce((v_actor.payload ->> 'current_round')::integer, 1)));
  v_state := public.vtt_read_class_state(v_actor.payload, v_scene, v_round);
  v_resource := (v_state ->> 'resource')::integer;
  if (v_actor.payload #>> '{progressao,classe_id}') is distinct from 'infiltrador' or v_resource < 1
     or (p_roll ->> 'regra') is distinct from '1d10' or p_roll ->> 'total' is null
     or coalesce(p_roll ->> 'intencaoTipo','') in ('ATAQUE','DEFESA') then
    raise exception 'A Brecha só pode ser gasta em um teste de infiltração.' using errcode = '23514';
  end if;
  if p_visibility not in ('public','private','gm') then
    raise exception 'Visibilidade inválida.' using errcode = '22023';
  end if;
  if p_visibility = 'gm' and not public.is_campaign_owner(p_campaign, auth.uid()) then p_visibility := 'private'; end if;
  v_roll := public.vtt_apply_test_increment(
    p_roll || jsonb_build_object(
      'modificador', coalesce((p_roll ->> 'modificador')::integer,0) + 1, 'brechaClasse','vantagem',
      'characterNome',v_actor.name,'characterId',p_actor,
      'efeitosClasse',jsonb_build_array(jsonb_build_object('id','brecha_vantagem','nome','Brecha','autor',v_actor.name,'detalhe','+1 no teste de infiltração'))
    ), (p_roll ->> 'total')::integer + 1, 0
  );
  v_payload := public.vtt_write_class_state(v_actor.payload, v_state || jsonb_build_object('resource', v_resource - 1));
  update public.characters set payload = v_payload where id = p_actor;
  v_log := public.append_table_log(p_campaign, 'rolagem_pericia', p_visibility, v_roll, p_actor);
  return jsonb_build_object('entry',to_jsonb(v_log),'source',v_payload);
end;
$$;
revoke all on function public.vtt_publish_class_brecha(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.vtt_publish_class_brecha(uuid, uuid, text, jsonb) to authenticated;

create function public.vtt_class_maintenance(p_campaign uuid, p_actor uuid, p_unit integer, p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.characters;
  v_state jsonb;
  v_unit jsonb;
  v_idx integer;
  v_item jsonb;
  v_doc jsonb;
  v_rules jsonb;
  v_scene integer;
  v_round integer;
  v_pa_before integer;
  v_pa_max integer;
  v_max integer;
  v_before integer;
  v_after integer;
  v_roll integer;
  v_key text;
  v_payload jsonb;
  v_log jsonb;
begin
  select current_scene, current_round into v_scene, v_round from public.campaigns where id = p_campaign for share;
  v_actor := public.vtt_lock_class_actor(p_campaign, p_actor);
  v_round := public.vtt_class_turn_round(p_campaign, null,
    greatest(v_round, coalesce((v_actor.payload ->> 'current_round')::integer, 1)));
  if (v_actor.payload #>> '{progressao,classe_id}') is distinct from 'tecnico' or p_unit is null or p_unit not between 0 and 2 then
    raise exception 'Manutenção exige uma Unidade de Campo do Técnico.' using errcode = '23514';
  end if;
  v_state := public.vtt_read_class_state(v_actor.payload, v_scene, v_round);
  select u into v_unit from jsonb_array_elements(coalesce(v_state -> 'entities','[]'::jsonb)) u
    where u ->> 'kind' = 'unidade' and u ->> 'id' = 'unit-' || p_unit;
  if v_unit is null or coalesce((v_unit ->> 'value')::integer, 0) <= 0 then
    raise exception 'Instale e ative a Unidade de Campo.' using errcode = '23514';
  end if;
  if (v_state #>> array['tecnico','fn',p_unit::text,'rodada'])::integer = v_round
     and (v_state #>> array['tecnico','fn',p_unit::text,'cena'])::integer = v_scene then
    raise exception 'Esta Unidade já executou uma Função nesta rodada.' using errcode = '23514';
  end if;
  select item, (ord - 1)::integer into v_item, v_idx
    from jsonb_array_elements(coalesce(v_actor.payload -> 'inventario','[]'::jsonb)) with ordinality inv(item,ord)
    where item ->> 'id' = p_item;
  if v_item is null then raise exception 'Escolha um equipamento do seu inventário.' using errcode = '23514'; end if;
  select payload into v_doc from public.content_documents
    where content_type = 'item' and slug = v_item ->> 'itemSlug' and status = 'published' limit 1;
  v_max := (v_doc #>> '{estatisticas,pd_max}')::integer;
  if v_max is null or v_max <= 0 then raise exception 'Este equipamento não possui PD.' using errcode = '23514'; end if;
  v_max := v_max + 5 * (select count(*) from jsonb_array_elements(coalesce(v_item -> 'propriedadesTecnicas', '[]'::jsonb)) prop
    where prop ->> 'key' = 'reforco' and coalesce(prop ->> 'workshopAuthor','') <> '');
  v_before := coalesce((v_item ->> 'pdAtual')::integer, v_max);
  if v_before >= v_max then raise exception 'Este equipamento já está com os PD no máximo.' using errcode = '23514'; end if;
  v_key := 'scene:manutencao:' || p_item;
  if (v_state -> 'uses') ? v_key then raise exception 'Este equipamento já recebeu Manutenção nesta cena.' using errcode = '23514'; end if;

  select payload into v_rules from public.content_documents
    where content_type = 'character_rule' and slug = 'regras_personagem' and status = 'published' limit 1;
  v_pa_max := greatest(0, public.vtt_hud_derived(v_actor.payload, coalesce(v_rules,'{}'::jsonb), 'pa_max'));
  v_pa_before := least(v_pa_max, greatest(0, coalesce((v_actor.payload #>> '{estado_jogo,pa_gastos}')::integer,0)));
  if v_pa_before >= v_pa_max then raise exception 'Manutenção exige 1 PA disponível.' using errcode = '23514'; end if;
  v_roll := 1 + floor(random() * 6)::integer;
  v_after := least(v_max, v_before + v_roll);
  v_state := v_state || jsonb_build_object(
    'uses', (v_state -> 'uses') || jsonb_build_object(v_key, 1),
    'tecnico', coalesce(v_state -> 'tecnico','{}'::jsonb) || jsonb_build_object('fn',
      coalesce(v_state #> '{tecnico,fn}','{}'::jsonb) || jsonb_build_object(
        p_unit::text, jsonb_build_object('id','manutencao','cena',v_scene,'rodada',v_round,'automatizada',true)
      ))
  );
  v_payload := public.vtt_write_class_state(v_actor.payload, v_state);
  v_payload := jsonb_set(v_payload, array['inventario',v_idx::text,'pdAtual'], to_jsonb(v_after));
  v_payload := jsonb_set(v_payload, '{estado_jogo}', coalesce(v_payload -> 'estado_jogo','{}'::jsonb)
    || jsonb_build_object('pa_gastos', least(v_pa_max, v_pa_before + 1)));
  update public.characters set payload = v_payload where id = p_actor;
  v_log := jsonb_build_object(
    'characterNome', v_actor.name, 'nome', 'Manutenção', 'alvo', coalesce(v_item ->> 'itemNome',v_doc ->> 'nome'),
    'dado',v_roll,'faces',6,'formula','1d6','custoPa',least(v_pa_max, v_pa_before + 1) - v_pa_before,
    'resultado',jsonb_build_object('valor',v_after-v_before,'antes',v_before,'depois',v_after,'rotulo','PD reparados')
  );
  perform public.append_table_log(p_campaign, 'class_ability_used', 'public', v_log, p_actor);
  return jsonb_build_object('source', v_payload, 'alvo', v_log ->> 'alvo', 'antes', v_before, 'depois', v_after);
end;
$$;
revoke all on function public.vtt_class_maintenance(uuid, uuid, integer, text) from public, anon;
grant execute on function public.vtt_class_maintenance(uuid, uuid, integer, text) to authenticated;

-- O narrador resolve dano com os redutores canônicos no servidor Next.
-- A RPC só aceita uma ficha que ele já pode editar, relê o alvo do
-- ataque e faz compare-and-swap. A trava e o log são do mesmo commit.
create function public.vtt_commit_class_aware_damage(
  p_campaign uuid, p_log uuid, p_target uuid, p_expected timestamptz,
  p_character jsonb, p_result jsonb
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_log public.table_logs;
  v_target public.characters;
  v_root text;
begin
  if v_uid is null or not public.is_campaign_owner(p_campaign, v_uid) then
    raise exception 'Só o narrador aplica o dano.' using errcode = '42501';
  end if;
  select * into v_log from public.table_logs where id = p_log and campaign_id = p_campaign and deleted_at is null;
  if v_log.id is null or v_log.type not in ('attack_resolved','spell_attack_resolved') or
     coalesce((v_log.payload ->> 'dano')::integer,(v_log.payload ->> 'danoTotal')::integer,0) <= 0 or
     coalesce(v_log.payload ->> 'alvoCharacterId',v_log.payload ->> 'defensorCharacterId',v_log.payload ->> 'targetCharacterId') is distinct from p_target::text then
    raise exception 'Ataque ou alvo indisponível.' using errcode = '23514';
  end if;
  v_root := coalesce(v_log.payload ->> 'workflowId', v_log.id::text);
  perform pg_advisory_xact_lock(hashtextextended(p_campaign::text || ':habilidade:' || v_root, 0));
  if exists (select 1 from public.campaign_workflow_steps where campaign_id = p_campaign and workflow_id = v_root and step = 'aplicar_dano') then
    return false;
  end if;
  select * into v_target from public.characters where id = p_target and campaign_id = p_campaign and archived_at is null for update;
  if v_target.id is null or v_target.updated_at is distinct from p_expected then
    raise exception 'O alvo mudou enquanto o dano era calculado. Tente novamente.' using errcode = '40001';
  end if;
  insert into public.campaign_workflow_steps (campaign_id,workflow_id,step,log_id,resultado,applied_by)
    values (p_campaign,v_root,'aplicar_dano',p_log,jsonb_build_object('alvoId',p_target,'dano',p_result -> 'dano'),v_uid);
  update public.characters set payload = p_character where id = p_target;
  perform public.append_table_log(p_campaign, 'attack_damage_applied', v_log.visibility,
    v_log.payload || p_result || jsonb_build_object('workflowId',v_root,'ataqueLogId',p_log,'danoAplicado',true),
    coalesce(v_log.character_id,p_target));
  return true;
end;
$$;
revoke all on function public.vtt_commit_class_aware_damage(uuid, uuid, uuid, timestamptz, jsonb, jsonb) from public, anon;
grant execute on function public.vtt_commit_class_aware_damage(uuid, uuid, uuid, timestamptz, jsonb, jsonb) to authenticated;

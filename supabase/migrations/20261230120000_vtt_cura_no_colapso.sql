-- Colapso do cap. 13: a cura de Âncora encerra Morrendo ou Delirando, e só o
-- Colapso do recurso recuperado. Todo o resto é igual a 20261204174845.
create or replace function public.vtt_use_class_healing(
  p_campaign_id uuid, p_actor_id uuid, p_target_id uuid, p_ability text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_actor public.characters;
  v_target public.characters;
  v_scene integer;
  v_required text;
  v_name text;
  v_resource text;
  v_sides integer;
  v_bonus integer;
  v_rules jsonb;
  v_max integer;
  v_before integer;
  v_after integer;
  v_face integer;
  v_pa_max integer;
  v_pa_before integer;
  v_pa_after integer;
  v_floor integer;
  v_actor_payload jsonb;
  v_target_payload jsonb;
  v_progression jsonb;
  v_collapsed jsonb;
  v_other jsonb;
  v_kept text[];
  v_end_collapse boolean;
  v_conditions jsonb;
  v_log jsonb;
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if v_uid is null or not public.is_campaign_member(p_campaign_id, v_uid) or not (
    public.is_character_controller_for(p_actor_id, p_campaign_id, v_uid)
    or public.is_campaign_owner(p_campaign_id, v_uid)
  ) then
    raise exception 'Você não pode agir por este personagem nesta mesa.' using errcode = '42501';
  end if;

  case p_ability
    when 'aterramento' then
      v_required := 'terapeuta'; v_name := 'Aterramento'; v_resource := 'pe'; v_sides := 6; v_bonus := 2;
    when 'socorros' then
      v_required := 'vitalista'; v_name := 'Primeiros Socorros'; v_resource := 'pv'; v_sides := 4; v_bonus := 0;
    else
      raise exception 'Habilidade de recuperação indisponível.' using errcode = '22023';
  end case;

  if p_target_id is null or p_target_id = p_actor_id then
    raise exception 'Escolha outro personagem como alvo.' using errcode = '23514';
  end if;

  -- A cena fica estável enquanto a cura é resolvida. Os dois personagens
  -- seguem a mesma ordem de lock usada pelo consumo de itens em aliados.
  select current_scene into v_scene from public.campaigns where id = p_campaign_id for share;
  perform 1 from public.characters
    where id in (p_actor_id, p_target_id) and campaign_id = p_campaign_id
    order by id for update;
  select * into v_actor from public.characters
    where id = p_actor_id and campaign_id = p_campaign_id and archived_at is null;
  select * into v_target from public.characters
    where id = p_target_id and campaign_id = p_campaign_id and archived_at is null
      and coalesce(payload #>> '{metadados,tipo_personagem}', 'jogador') = 'jogador';

  if v_actor.id is null or v_target.id is null or v_scene is null then
    raise exception 'O personagem ou o aliado está indisponível nesta mesa.' using errcode = '23514';
  end if;
  v_progression := v_actor.payload -> 'progressao';
  if (v_progression ->> 'classe_id') is distinct from 'ancora'
     or (v_progression ->> 'subclasse_id') is distinct from v_required
     or not coalesce((v_progression ->> 'ranking') in ('E', 'D', 'C', 'B', 'A', 'S', 'S+'), false) then
    raise exception 'Esta ficha não tem essa habilidade no Ranking atual.' using errcode = '23514';
  end if;

  select payload into v_rules from public.content_documents
    where content_type = 'character_rule' and slug = 'regras_personagem' and status = 'published'
    limit 1;
  v_rules := coalesce(v_rules, '{}'::jsonb);
  v_max := greatest(0, public.vtt_hud_derived(v_target.payload, v_rules, v_resource || '_max'));
  v_before := coalesce((v_target.payload #>> array['recursos_atuais', v_resource])::integer, v_max);
  if v_before >= v_max then
    raise exception 'O alvo já está com % no máximo.', upper(v_resource) using errcode = '23514';
  end if;

  -- Os dois Colapsos podem correr juntos: `v_collapsed` é o do recurso curado.
  if coalesce(v_target.payload #>> '{colapso,desfecho}', '') in ('morte', 'coma')
     or coalesce(v_target.payload #>> '{colapso_simultaneo,desfecho}', '') in ('morte', 'coma') then
    raise exception 'O alvo precisa de um retorno confirmado após o Colapso.' using errcode = '23514';
  end if;

  if v_target.payload #>> '{colapso_simultaneo,ativo}' = 'true' and v_target.payload #>> '{colapso_simultaneo,tipo}' = v_resource then
    v_collapsed := v_target.payload -> 'colapso_simultaneo';
    v_other := v_target.payload -> 'colapso';
  else
    v_collapsed := v_target.payload -> 'colapso';
    v_other := v_target.payload -> 'colapso_simultaneo';
  end if;
  if coalesce(v_other ->> 'ativo', 'false') <> 'true' then v_other := null; end if;

  insert into public.vtt_class_healing_uses (campaign_id, scene, target_id, ability)
    values (p_campaign_id, v_scene, p_target_id, p_ability)
    on conflict do nothing;
  if not found then
    raise exception 'Este aliado já recebeu % nesta cena.', v_name using errcode = '23514';
  end if;

  v_face := 1 + floor(random() * v_sides)::integer;
  v_after := least(v_max, v_before + v_face + v_bonus);
  v_floor := case when v_resource = 'pe' then -greatest(1, ceil(v_max / 2.0)::integer) else 0 end;
  v_end_collapse := coalesce(v_collapsed ->> 'ativo', 'false') = 'true'
    and (v_collapsed ->> 'tipo') is not distinct from v_resource
    and v_before <= v_floor and v_after > v_floor;
  v_target_payload := jsonb_set(v_target.payload, '{recursos_atuais}',
    coalesce(nullif(v_target.payload -> 'recursos_atuais', 'null'::jsonb), '{}'::jsonb)
    || jsonb_build_object(v_resource, v_after));

  -- As Condições do Colapso que continua.
  v_kept := case when v_other is null then array[]::text[] else
    array[case when v_other ->> 'tipo' = 'pe' then 'delirando' else 'morrendo' end]
    || case when coalesce((v_other ->> 'segmentos')::integer, 0) >= 3 then array['inconsciente'] else array[]::text[] end
  end;

  -- Espelha reduceConditionLevel e endCollapseByHealing da ficha.
  if v_resource = 'pv' or v_end_collapse then
    select coalesce(jsonb_agg(
      case
        when c ->> 'ativa' = 'true' and v_resource = 'pv'
             and c ->> 'conditionId' in ('contundido', 'sangrando') then
          case when coalesce((c ->> 'nivel')::integer, 1) > 1
            then c || jsonb_build_object('nivel', (c ->> 'nivel')::integer - 1)
            else c || jsonb_build_object('nivel', 0, 'ativa', false, 'removidaEm', v_now, 'removidaOrigem', 'cura_pv')
          end
        when c ->> 'ativa' = 'true' and v_end_collapse and c ->> 'origem' like 'Colapso%'
             and c ->> 'conditionId' in ('morrendo', 'delirando', 'inconsciente')
             and not (c ->> 'conditionId' = any(v_kept)) then
          c || jsonb_build_object('ativa', false, 'removidaEm', v_now)
        else c
      end order by ord), '[]'::jsonb)
    into v_conditions
    from jsonb_array_elements(case when jsonb_typeof(v_target_payload -> 'condicoes_ativas') = 'array'
      then v_target_payload -> 'condicoes_ativas' else '[]'::jsonb end) with ordinality as cond(c, ord);
    v_target_payload := jsonb_set(v_target_payload, '{condicoes_ativas}', v_conditions);
  end if;
  if v_end_collapse then
    -- O que continua fica em `colapso`; sem nenhum, guarda-se o que acabou.
    v_target_payload := jsonb_set(v_target_payload - 'colapso_simultaneo', '{colapso}', coalesce(v_other, (v_collapsed - 'recente') ||
      jsonb_build_object('ativo', false, 'encerradoEm', v_now, 'cicatrizPendente', true, 'ultimoEvento', 'encerrado_cura')));
  end if;

  -- Mesma saturação de somarPaGastos e do HUD da ficha.
  v_pa_max := greatest(0, public.vtt_hud_derived(v_actor.payload, v_rules, 'pa_max'));
  v_pa_before := least(v_pa_max, greatest(0, coalesce((v_actor.payload #>> '{estado_jogo,pa_gastos}')::integer, 0)));
  v_pa_after := least(v_pa_max, v_pa_before + 2);
  v_actor_payload := jsonb_set(v_actor.payload, '{estado_jogo}',
    coalesce(nullif(v_actor.payload -> 'estado_jogo', 'null'::jsonb), '{}'::jsonb) ||
    jsonb_build_object('pa_gastos', v_pa_after));

  update public.characters set payload = v_target_payload where id = v_target.id;
  update public.characters set payload = v_actor_payload where id = v_actor.id;
  v_log := jsonb_build_object(
    'characterNome', v_actor.name, 'nome', v_name, 'alvo', v_target.name, 'alvoId', v_target.id,
    'formula', '1d' || v_sides || case when v_bonus > 0 then ' + ' || v_bonus else '' end,
    'dado', v_face, 'faces', v_sides, 'bonus', v_bonus, 'custoPa', v_pa_after - v_pa_before,
    'resultado', jsonb_build_object(
      'valor', v_after - v_before, 'rotulo', upper(v_resource) || ' recuperados', 'antes', v_before, 'depois', v_after
    )
  );
  perform public.append_table_log(p_campaign_id, 'class_ability_used', 'public', v_log, v_actor.id);
  return jsonb_build_object(
    'source', v_actor_payload, 'paGasto', v_pa_after - v_pa_before, 'alvoId', v_target.id,
    'alvoNome', v_target.name, 'nome', v_name, 'recurso', v_resource,
    'antes', v_before, 'depois', v_after
  );
end;
$$;

revoke all on function public.vtt_use_class_healing(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.vtt_use_class_healing(uuid, uuid, uuid, text) to authenticated;

-- =====================================================================
-- Interruptor na porta, e a porta passa a alcançar 2,5 m
--
-- O jogador acende e apaga a luz da sala em que o token dele está, a até
-- 2,5 m do meio de uma porta. Abrir, fechar e o Desafio de Acesso usam a
-- mesma distância (era 2 m). A tela faz a mesma conta: ALCANCE_PORTA_M,
-- em dominio/visao.ts.
--
-- A sala é o desenho das paredes, que o banco não calcula: quem pede diz o
-- ponto que marca a sala, como em `atmosfera.luz.salas`. O banco confere o
-- token, a porta, a distância, a energia e se a sala tem interruptor, e só
-- muda o nível daquela sala. Ele não confere se a porta é mesmo dessa sala. A cor e o resto continuam do narrador.
-- =====================================================================
begin;

create or replace function public.vtt_usar_porta(p_abertura_id uuid, p_estado text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_w  public.vtt_walls;
  v_a  jsonb;
  v_b  jsonb;
  v_ax double precision; v_ay double precision;
  v_bx double precision; v_by double precision;
  v_cx double precision; v_cy double precision;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null or v_ab.tipo <> 'porta' then
    raise exception 'Porta não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.vtt_pode_interagir_cena(v_ab.scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('aberta', 'fechada', 'trancada', 'secreta') then
    raise exception 'Estado de porta inválido.' using errcode = 'invalid_parameter_value';
  end if;
  if not public.is_campaign_owner(v_ab.campaign_id, auth.uid()) then
    -- Jogador só abre e fecha, e só com um token seu a até 2,5 m do meio da porta.
    if v_ab.estado not in ('aberta', 'fechada') or p_estado not in ('aberta', 'fechada') then
      raise exception 'Trancada.' using errcode = '42501';
    end if;
    select * into v_w from public.vtt_walls where id = v_ab.wall_id;
    v_a := v_w.pontos -> v_ab.segmento;
    v_b := v_w.pontos -> (v_ab.segmento + 1);
    v_ax := sqrt(3) * ((v_a->>'q')::double precision + (v_a->>'r')::double precision / 2);
    v_ay := 1.5 * (v_a->>'r')::double precision;
    v_bx := sqrt(3) * ((v_b->>'q')::double precision + (v_b->>'r')::double precision / 2);
    v_by := 1.5 * (v_b->>'r')::double precision;
    v_cx := v_ax + (v_bx - v_ax) * v_ab.t;
    v_cy := v_ay + (v_by - v_ay) * v_ab.t;
    if not exists (
      select 1 from public.vtt_tokens t
       where t.scene_id = v_ab.scene_id
         and public.can_move_vtt_token(t.id, auth.uid())
         and sqrt(power(sqrt(3) * ((t.q + t.offset_q) + (t.r + t.offset_r) / 2.0) - v_cx, 2)
                + power(1.5 * (t.r + t.offset_r) - v_cy, 2)) / sqrt(3) <= 2.5
    ) then
      raise exception 'A porta está fora do alcance.' using errcode = '42501';
    end if;
  end if;
  update public.vtt_wall_openings set estado = p_estado where id = p_abertura_id returning * into v_ab;
  return jsonb_build_object('id', v_ab.id, 'estado', v_ab.estado, 'revision', v_ab.revision);
end $$;

-- O token está nesta cena, é de quem pede e fica a até 2,5 m do meio da
-- porta. O narrador não tem distância.
create or replace function public.vtt_operador_da_porta(p_ab public.vtt_wall_openings, p_token_id uuid) returns public.vtt_tokens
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
        + power(1.5 * (v_t.r + v_t.offset_r) - (v_ay + (v_by - v_ay) * p_ab.t), 2)) / sqrt(3) > 2.5 then
    raise exception 'A porta está fora do alcance.' using errcode = '42501';
  end if;
  return v_t;
end $$;

create function public.vtt_usar_interruptor(p_abertura_id uuid, p_token_id uuid, p_ponto jsonb, p_ligar boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab    public.vtt_wall_openings;
  v_cena  public.vtt_scenes;
  v_atm   jsonb;
  v_luz   jsonb;
  v_salas jsonb;
  v_sala  jsonb;
  v_i     integer;
  v_nivel integer;
  v_antes integer;
begin
  if p_ligar is null or jsonb_typeof(p_ponto -> 'q') is distinct from 'number' or jsonb_typeof(p_ponto -> 'r') is distinct from 'number'
     or abs((p_ponto ->> 'q')::numeric) > 10000 or abs((p_ponto ->> 'r')::numeric) > 10000 then
    raise exception 'Sala inválida.' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id;
  if v_ab.id is null or v_ab.tipo <> 'porta'
     or (v_ab.estado = 'secreta' and not public.is_campaign_owner(v_ab.campaign_id, auth.uid())) then
    raise exception 'Porta não encontrada.' using errcode = 'no_data_found';
  end if;
  perform public.vtt_operador_da_porta(v_ab, p_token_id);

  select * into v_cena from public.vtt_scenes where id = v_ab.scene_id for update;
  v_atm := case when jsonb_typeof(v_cena.camadas -> 'atmosfera') = 'object' then v_cena.camadas -> 'atmosfera' else '{}'::jsonb end;
  v_luz := case when jsonb_typeof(v_atm -> 'luz') = 'object' then v_atm -> 'luz' else '{}'::jsonb end;
  v_salas := case when jsonb_typeof(v_luz -> 'salas') = 'array' then v_luz -> 'salas' else '[]'::jsonb end;

  if v_luz -> 'energia' = 'false'::jsonb then
    raise exception 'Sem energia.' using errcode = '42501';
  end if;
  -- Enquanto o narrador não mexe na luz do lugar, não há interruptor.
  if jsonb_array_length(v_salas) = 0 and coalesce(v_luz -> 'fora' -> 'nivel', '2'::jsonb) = '2'::jsonb
     and coalesce(v_luz -> 'fora' ->> 'cor', 'branca') = 'branca' then
    raise exception 'Esta sala não tem interruptor.' using errcode = '42501';
  end if;

  select e, (o - 1)::integer into v_sala, v_i
    from jsonb_array_elements(v_salas) with ordinality x(e, o)
   where e -> 'ponto' -> 'q' = p_ponto -> 'q' and e -> 'ponto' -> 'r' = p_ponto -> 'r'
   order by o limit 1;
  if v_sala -> 'interruptor' = 'false'::jsonb then
    raise exception 'Esta sala não tem interruptor.' using errcode = '42501';
  end if;

  v_nivel := case when v_sala -> 'nivel' in ('0'::jsonb, '1'::jsonb, '2'::jsonb) then (v_sala ->> 'nivel')::integer else 2 end;
  v_antes := case when v_nivel > 0 then v_nivel when v_sala -> 'antes' in ('1'::jsonb, '2'::jsonb) then (v_sala ->> 'antes')::integer else 2 end;
  if (v_nivel > 0) <> p_ligar then
    if v_i is null then
      if jsonb_array_length(v_salas) >= 200 then raise exception 'Salas demais nesta cena.' using errcode = 'program_limit_exceeded'; end if;
      v_salas := v_salas || jsonb_build_array(jsonb_build_object(
        'ponto', jsonb_build_object('q', p_ponto -> 'q', 'r', p_ponto -> 'r'),
        'nivel', 0, 'antes', v_antes, 'cor', 'branca', 'falhando', false, 'sensor', false, 'interruptor', null));
    else
      v_salas := jsonb_set(v_salas, array[v_i::text], v_sala || jsonb_build_object('nivel', case when p_ligar then v_antes else 0 end, 'antes', v_antes));
    end if;
    v_atm := v_atm || jsonb_build_object('luz', v_luz || jsonb_build_object('salas', v_salas));
    update public.vtt_scenes
       set camadas = camadas || jsonb_build_object('atmosfera', v_atm), revision = revision + 1
     where id = v_cena.id
    returning * into v_cena;
  end if;
  return jsonb_build_object('camadas', v_cena.camadas, 'revision', v_cena.revision);
end $$;
revoke all on function public.vtt_usar_interruptor(uuid, uuid, jsonb, boolean) from public, anon;
grant execute on function public.vtt_usar_interruptor(uuid, uuid, jsonb, boolean) to authenticated;

commit;

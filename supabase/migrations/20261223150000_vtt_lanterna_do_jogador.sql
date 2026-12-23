-- =====================================================================
-- Lanterna: o jogador acende e apaga a do próprio token
--
-- A luz da cena mora em `vtt_scenes.camadas -> atmosfera -> luz`, que só o
-- narrador escreve (0093). Aqui o jogador mexe numa coisa só: o próprio
-- token na lista de quem está com a lanterna acesa. Para acender, a ficha
-- precisa ter o item; apagar vale sempre.
--
-- `vtt_tem_lanterna` faz a mesma conta de src/lib/character/lanternas.ts.
-- =====================================================================
begin;

create function public.vtt_tem_lanterna(p_character_id uuid, p_qual text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
      from public.characters c,
           jsonb_array_elements(case when jsonb_typeof(c.payload -> 'inventario') = 'array'
                                     then c.payload -> 'inventario' else '[]'::jsonb end) i
     where c.id = p_character_id
       and coalesce(i ->> 'estado', '') <> 'abrigo'
       and coalesce(i ->> 'quantidade', '') <> '0'
       and (position('lanterna_' || p_qual in lower(coalesce(i ->> 'itemSlug', ''))) > 0
         or position('lanterna ' || p_qual in translate(lower(coalesce(i ->> 'itemNome', '')), 'áúÁÚ', 'auau')) > 0)
  )
$$;
revoke all on function public.vtt_tem_lanterna(uuid, text) from public, anon, authenticated;

create function public.vtt_usar_lanterna(p_token_id uuid, p_qual text, p_ligada boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_token public.vtt_tokens;
  v_cena  public.vtt_scenes;
  v_atm   jsonb;
  v_luz   jsonb;
  v_lista jsonb;
begin
  if p_ligada is null or p_qual is null or p_qual not in ('runica', 'tatica') then
    raise exception 'Lanterna inválida.' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_token from public.vtt_tokens where id = p_token_id;
  if v_token.id is null or not public.can_move_vtt_token(p_token_id, auth.uid()) then
    raise exception 'Este token não é seu.' using errcode = '42501';
  end if;
  if p_ligada and not public.is_campaign_owner(v_token.campaign_id, auth.uid())
     and not public.vtt_tem_lanterna(v_token.character_id, p_qual) then
    raise exception 'O personagem não tem essa lanterna.' using errcode = '42501';
  end if;

  select * into v_cena from public.vtt_scenes where id = v_token.scene_id for update;
  v_atm := case when jsonb_typeof(v_cena.camadas -> 'atmosfera') = 'object' then v_cena.camadas -> 'atmosfera' else '{}'::jsonb end;
  v_luz := case when jsonb_typeof(v_atm -> 'luz') = 'object' then v_atm -> 'luz' else '{}'::jsonb end;
  v_lista := case when jsonb_typeof(v_luz -> p_qual) = 'array' then v_luz -> p_qual else '[]'::jsonb end;

  if (v_lista ? p_token_id::text) <> p_ligada then
    v_lista := case when p_ligada then v_lista || to_jsonb(p_token_id::text) else v_lista - p_token_id::text end;
    v_luz := v_luz || jsonb_build_object(p_qual, v_lista);
    v_atm := v_atm || jsonb_build_object('luz', v_luz);
    update public.vtt_scenes
       set camadas = camadas || jsonb_build_object('atmosfera', v_atm), revision = revision + 1
     where id = v_cena.id
    returning * into v_cena;
  end if;
  return jsonb_build_object('camadas', v_cena.camadas, 'revision', v_cena.revision);
end $$;
revoke all on function public.vtt_usar_lanterna(uuid, text, boolean) from public, anon;
grant execute on function public.vtt_usar_lanterna(uuid, text, boolean) to authenticated;

commit;

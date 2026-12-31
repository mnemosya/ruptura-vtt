-- Guarda a carteira de RPI contra gravações concorrentes da ficha.
-- A RPC original continua responsável pela autorização e validação do payload.
create function public.update_character_sheet_payload_rpi(
  p_character_id uuid,
  p_payload jsonb,
  p_carteira_esperada jsonb
)
returns public.characters
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- O bloqueio e a checagem vivem na RPC com a permissão de escrita da ficha.
  -- O marcador é consumido dentro da mesma transação e não entra no payload salvo.
  return public.update_character_sheet_payload(p_character_id, p_payload || jsonb_build_object(
    '__carteira_rpi_esperada', coalesce(p_carteira_esperada, 'null'::jsonb)
  ));
end;
$$;

revoke all on function public.update_character_sheet_payload_rpi(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.update_character_sheet_payload_rpi(uuid, jsonb, jsonb) to authenticated;

do $migration$
declare
  definicao text := pg_get_functiondef('public.update_character_sheet_payload(uuid,jsonb)'::regprocedure);
  consulta text := 'select campaign_id, payload into v_campaign_id, v_existing from characters where id = p_character_id;';
  atribuicao text := 'v_final_payload := p_payload;';
begin
  if position(consulta in definicao) = 0 or position(atribuicao in definicao) = 0 then
    raise exception 'A função de gravação de personagem mudou. Revise a proteção da carteira de RPI.';
  end if;
  definicao := replace(definicao, consulta,
    'select campaign_id, payload into v_campaign_id, v_existing from characters where id = p_character_id for update;');
  definicao := replace(definicao, atribuicao, $body$
  if p_payload ? '__carteira_rpi_esperada'
     and p_payload->'__carteira_rpi_esperada' is distinct from
       coalesce(v_existing #> '{metadados,carteira_rpi}', 'null'::jsonb) then
    raise exception 'rpi_conflito' using errcode = 'check_violation';
  end if;

  v_final_payload := p_payload - '__carteira_rpi_esperada';

  if not (p_payload ? '__carteira_rpi_esperada') and v_existing #> '{metadados,carteira_rpi}' is not null then
    v_final_payload := jsonb_set(v_final_payload, '{metadados}', coalesce(v_final_payload->'metadados', '{}'::jsonb));
    v_final_payload := jsonb_set(v_final_payload, '{metadados,carteira_rpi}', v_existing #> '{metadados,carteira_rpi}');
  end if;

  if v_final_payload #>> '{metadados,carteira_rpi,ativoId}' is not null
     and not exists (
       select 1
       from jsonb_array_elements(v_final_payload #> '{metadados,carteira_rpi,registros}') r
       where r->>'id' = v_final_payload #>> '{metadados,carteira_rpi,ativoId}'
         and coalesce(r->>'arquivado', 'false') = 'false'
     ) then
    raise exception 'RPI ativo inválido.' using errcode = '22023';
  end if;
$body$);
  execute definicao;
end $migration$;

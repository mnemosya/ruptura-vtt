-- A mesa conclui a magia sozinha.
--
-- Quem conjura pode ser um jogador, e a conta dele não escreve na ficha do
-- alvo. O servidor já conferiu a jogada; esta função deixa só ele gravar o
-- resultado como o dono da campanha, dentro das mesmas regras de sempre: cada
-- função chamada continua conferindo se esse dono pode mexer na cena, no token
-- e na ficha. Uma campanha nunca alcança outra.
--
-- Só `service_role` executa. O navegador não tem como chamá-la.

begin;

create or replace function public.vtt_como_mesa(p_campaign_id uuid, p_funcao text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dono uuid;
  v_saida jsonb;
begin
  select owner_id into v_dono from public.campaigns where id = p_campaign_id;
  if v_dono is null then
    raise exception 'Campanha sem dono.' using errcode = 'no_data_found';
  end if;

  -- Vale só até o fim desta transação.
  perform set_config('request.jwt.claim.sub', v_dono::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_dono, 'role', 'authenticated')::text, true);

  case p_funcao
    when 'read_vtt_scene_tokens' then
      v_saida := public.read_vtt_scene_tokens((p_args ->> 'p_scene_id')::uuid);
    when 'read_vtt_token_hud' then
      v_saida := public.read_vtt_token_hud((p_args ->> 'p_token_id')::uuid);
    when 'append_table_log' then
      if (p_args ->> 'p_campaign_id')::uuid is distinct from p_campaign_id then
        raise exception 'Registro de outra campanha.' using errcode = 'insufficient_privilege';
      end if;
      select to_jsonb(x) into v_saida from public.append_table_log(
        p_campaign_id, p_args ->> 'p_type', p_args ->> 'p_visibility', p_args -> 'p_payload', (p_args ->> 'p_character_id')::uuid) x;
    when 'update_character_sheet_payload' then
      select to_jsonb(x) into v_saida from public.update_character_sheet_payload((p_args ->> 'p_character_id')::uuid, p_args -> 'p_payload') x;
    when 'update_linked_vtt_hud_character' then
      select to_jsonb(x) into v_saida from public.update_linked_vtt_hud_character(
        (p_args ->> 'p_token_id')::uuid, (p_args ->> 'p_expected_updated_at')::timestamptz, p_args -> 'p_payload') x;
    when 'mutate_unlinked_vtt_token_hud' then
      v_saida := to_jsonb(public.mutate_unlinked_vtt_token_hud(
        (p_args ->> 'p_token_id')::uuid, p_args ->> 'p_kind', p_args -> 'p_value', (p_args ->> 'p_expected_revision')::integer));
    when 'atualizar_vtt_trilha' then
      select to_jsonb(x) into v_saida from public.atualizar_vtt_trilha(
        (p_args ->> 'p_scene_id')::uuid, p_args -> 'p_estado', (p_args ->> 'p_expected_revision')::integer) x;
    else
      raise exception 'Função fora da lista: %', p_funcao using errcode = 'insufficient_privilege';
  end case;

  return v_saida;
end;
$$;

revoke all on function public.vtt_como_mesa(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.vtt_como_mesa(uuid, text, jsonb) to service_role;

commit;

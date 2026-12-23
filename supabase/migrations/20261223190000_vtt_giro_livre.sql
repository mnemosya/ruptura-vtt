-- =====================================================================
-- Giro livre do token
--
-- Na cena sem grade o token olha para qualquer ângulo. `direcao` continua
-- em passos de 60°, de 0 até antes de 6, e passa a aceitar casas decimais:
-- os valores de hoje (0 a 5) ficam iguais. O olhar não muda as células
-- ocupadas nem entra em regra nenhuma.
-- =====================================================================
begin;

alter table public.vtt_tokens drop constraint vtt_tokens_direcao_valida;
alter table public.vtt_tokens alter column direcao type double precision;
alter table public.vtt_tokens add constraint vtt_tokens_direcao_valida check (direcao >= 0 and direcao < 6);
comment on column public.vtt_tokens.direcao is
  'Para onde o token olha, em passos de 60° anti-horários na tela: 0 = direita. Aceita casas decimais (cena sem grade). Não afeta as células ocupadas.';

-- Tipo novo no parâmetro cria sobrecarga, que o PostgREST recusa: sai a antiga.
drop function public.apontar_vtt_token(uuid, integer, integer);
create function public.apontar_vtt_token(
  p_token_id uuid,
  p_direcao double precision,
  p_expected_revision integer
) returns vtt_tokens
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token vtt_tokens;
begin
  select * into v_token from vtt_tokens where id = p_token_id for update;
  if v_token is null then
    raise exception 'Token não encontrado.' using errcode = 'no_data_found';
  end if;
  if not can_move_vtt_token(p_token_id) then
    raise exception 'Sem permissão para virar este token.' using errcode = 'insufficient_privilege';
  end if;
  if v_token.bloqueado and not is_campaign_owner(v_token.campaign_id) then
    raise exception 'Token travado.' using errcode = 'insufficient_privilege';
  end if;
  if v_token.revision <> p_expected_revision then
    raise exception 'Revisão desatualizada — outra pessoa já alterou este token.' using errcode = 'check_violation';
  end if;
  if p_direcao is null or not (p_direcao >= 0 and p_direcao < 6) then
    raise exception 'Direção inválida.' using errcode = 'invalid_parameter_value';
  end if;

  update vtt_tokens
     set direcao = p_direcao, revision = revision + 1, updated_at = now()
   where id = p_token_id
  returning * into v_token;

  perform realtime.send(
    jsonb_build_object('v', 1, 'campaignId', v_token.campaign_id::text, 'sceneId', v_token.scene_id::text, 'ts', (extract(epoch from clock_timestamp()) * 1000)::bigint),
    'tokens_changed', 'campaign:' || v_token.campaign_id::text || ':scene:' || v_token.scene_id::text || ':vtt:tokens-changed', true
  );

  return v_token;
end;
$$;
revoke all on function public.apontar_vtt_token(uuid, double precision, integer) from public, anon;
grant execute on function public.apontar_vtt_token(uuid, double precision, integer) to authenticated;

commit;

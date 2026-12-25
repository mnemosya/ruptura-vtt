-- Cena sem grade: o ping sai do ponto exato, não do centro da célula.
-- Só os tipos de p_q/p_r mudam (integer -> numeric); quem manda inteiro
-- continua igual. É preciso trocar a função, e não sobrepor: duas versões
-- com o mesmo nome deixariam a chamada ambígua.
begin;

drop function if exists public.vtt_ping(uuid, uuid, integer, integer, boolean);

create or replace function public.vtt_ping(p_campaign_id uuid, p_scene_id uuid, p_q numeric, p_r numeric, p_foco boolean default false)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_scene vtt_scenes;
  v_uid uuid := auth.uid();
  v_q_min integer;
  v_linha integer := round(p_r);
  v_count integer;
  v_payload jsonb;
begin
  if v_uid is null then
    raise exception 'Sessão expirada.' using errcode = 'insufficient_privilege';
  end if;
  if not public.vtt_pode_interagir_cena(p_scene_id) then
    raise exception 'Você não está nesta cena.' using errcode = 'insufficient_privilege';
  end if;

  select * into v_scene from vtt_scenes where id = p_scene_id and campaign_id = p_campaign_id;
  if v_scene is null then
    raise exception 'Cena não encontrada para esta campanha.' using errcode = 'no_data_found';
  end if;

  if v_linha < 0 or v_linha >= v_scene.altura then
    raise exception 'Ping fora dos limites da cena.' using errcode = 'invalid_parameter_value';
  end if;
  v_q_min := -(v_linha / 2);
  -- Para inteiro, o mesmo limite de antes; para fração, a borda da célula da ponta conta.
  if p_q <= v_q_min - 1 or p_q >= v_q_min + v_scene.largura then
    raise exception 'Ping fora dos limites da cena.' using errcode = 'invalid_parameter_value';
  end if;

  insert into vtt_ping_throttle (user_id, campaign_id, window_start, count)
  values (v_uid, p_campaign_id, clock_timestamp(), 1)
  on conflict (user_id, campaign_id) do update
    set window_start = case when clock_timestamp() - vtt_ping_throttle.window_start > interval '3 seconds'
                        then clock_timestamp() else vtt_ping_throttle.window_start end,
        count = case when clock_timestamp() - vtt_ping_throttle.window_start > interval '3 seconds'
                 then 1 else vtt_ping_throttle.count + 1 end
  returning count into v_count;

  if v_count > 5 then
    return false;
  end if;

  v_payload := jsonb_build_object(
    'v', 1,
    'id', gen_random_uuid()::text,
    'campaignId', p_campaign_id::text,
    'sceneId', p_scene_id::text,
    'autorId', v_uid::text,
    'q', p_q,
    'r', p_r,
    'largura', v_scene.largura,
    'altura', v_scene.altura,
    'foco', coalesce(p_foco, false),
    -- Ruído no escuro: quem recebe precisa saber se veio do narrador.
    'narrador', public.is_campaign_owner(p_campaign_id, v_uid),
    'ts', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  perform realtime.send(
    v_payload, 'ping',
    'campaign:' || p_campaign_id::text || ':scene:' || p_scene_id::text || ':vtt:ping',
    true
  );
  return true;
end;
$function$;

revoke all on function public.vtt_ping(uuid, uuid, numeric, numeric, boolean) from public, anon;
grant execute on function public.vtt_ping(uuid, uuid, numeric, numeric, boolean) to authenticated;

commit;

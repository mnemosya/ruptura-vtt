-- =====================================================================
-- Visibilidade marcada no token: iluminação baixa, escuridão e névoa
--
-- O narrador marca à mão. A marca aparece no token e vira sugestão na
-- rolagem; não muda o que o token enxerga no mapa. Quem vê o token vê a
-- marca: é o ambiente dele, não um dado da ficha.
--
-- Não mexe em `revision`: marcar não pode fazer a próxima escrita do token
-- (mover, virar) ser recusada.
-- =====================================================================
begin;

alter table public.vtt_tokens add column visibilidade text[] not null default '{}'
  constraint vtt_tokens_visibilidade_valida check (
    visibilidade <@ array['iluminacao_baixa', 'escuridao', 'nevoa']::text[]
    and not visibilidade @> array['iluminacao_baixa', 'escuridao']::text[]
  );
comment on column public.vtt_tokens.visibilidade is
  'Visibilidade marcada à mão pelo narrador (PERIGOS E AMBIENTES). Só sugere na rolagem. Iluminação baixa e escuridão não convivem.';

-- A leitura da cena e a cópia de token passam a levar a marca.
do $$
declare
  definicao text;
  campo constant text := '''visivel'', v_token.visivel,';
  colunas constant text := 'pv_atual, pv_max, condicoes';
  valores constant text := 'v_origem.pv_max, v_origem.condicoes';
begin
  definicao := pg_get_functiondef('public.read_vtt_scene_tokens(uuid)'::regprocedure);
  if strpos(definicao, campo) = 0 then raise exception 'Leitura de tokens desconhecida'; end if;
  execute replace(definicao, campo, campo || ' ''visibilidade'', to_jsonb(v_token.visibilidade),');

  definicao := pg_get_functiondef('public.duplicate_vtt_token(uuid,integer,integer)'::regprocedure);
  if strpos(definicao, colunas) = 0 or strpos(definicao, valores) = 0 then raise exception 'Cópia de token desconhecida'; end if;
  execute replace(replace(definicao, valores, valores || ', v_origem.visibilidade'), colunas, colunas || ', visibilidade');
end $$;

-- Grava o conjunto inteiro de cada token: {"<token>": ["nevoa"], ...}.
create function public.vtt_definir_visibilidade(p_scene_id uuid, p_marcas jsonb) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_campanha uuid;
  v_total integer;
begin
  select campaign_id into v_campanha from public.vtt_scenes where id = p_scene_id;
  if v_campanha is null then
    raise exception 'Cena não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.is_campaign_owner(v_campanha, auth.uid()) or not public.vtt_pode_interagir_cena(p_scene_id) then
    raise exception 'Só o narrador marca a visibilidade.' using errcode = '42501';
  end if;
  if p_marcas is null or jsonb_typeof(p_marcas) <> 'object' then
    raise exception 'Marcas inválidas.' using errcode = '22023';
  end if;

  update public.vtt_tokens t
     set visibilidade = array(select jsonb_array_elements_text(m.value)), updated_at = now()
    from jsonb_each(p_marcas) m
   where t.id = m.key::uuid and t.scene_id = p_scene_id;
  get diagnostics v_total = row_count;

  perform realtime.send(
    jsonb_build_object('v', 1, 'campaignId', v_campanha::text, 'sceneId', p_scene_id::text,
                       'ts', (extract(epoch from clock_timestamp()) * 1000)::bigint),
    'tokens_changed',
    'campaign:' || v_campanha::text || ':scene:' || p_scene_id::text || ':vtt:tokens-changed',
    true
  );
  return v_total;
end $$;
revoke all on function public.vtt_definir_visibilidade(uuid, jsonb) from public, anon;
grant execute on function public.vtt_definir_visibilidade(uuid, jsonb) to authenticated;

commit;
notify pgrst, 'reload schema';

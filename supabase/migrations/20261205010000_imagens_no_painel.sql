-- Imagens viram aba do painel, aberta também ao jogador.
--
-- 1. `read_vtt_campaign_images` deixa de ser só do narrador:
--    · narrador: todo asset `ready` da campanha (como antes);
--    · participante: só os que ELE enviou (`uploaded_by`).
--    E passa a dizer DE ONDE cada uso vem — chat (quem mandou, quando),
--    avatar/companheiro (de qual ficha), retrato (de qual token) —, que
--    é o que a aba mostra no selo e na confirmação de excluir.
-- 2. `vtt_asset_assinavel_para`: quem enviou o arquivo sempre pode vê-lo,
--    mesmo sem uso nenhum (a aba lista o que a pessoa subiu).
-- 3. `vtt_excluir_imagem_da_campanha`: o participante exclui o que
--    enviou, desde que todo uso seja dele (fichas dele, tokens das fichas
--    dele, mensagens dele). Uso do narrador ou de outra pessoa trava.
--    O narrador continua excluindo qualquer imagem, em cascata (0154).

begin;

create or replace function public.read_vtt_campaign_images(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_narrador boolean := is_campaign_owner(p_campaign_id);
begin
  if not v_narrador and not is_campaign_member(p_campaign_id, v_user) then
    raise exception 'Sem acesso.' using errcode = 'insufficient_privilege';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'width_px', a.width_px, 'height_px', a.height_px,
      'bytes', a.bytes, 'created_at', a.created_at,
      'minha', a.uploaded_by = v_user,
      'usos_cena', (select count(*) from vtt_scene_images si where si.image_id = a.id),
      'usos_retrato', (select count(*) from vtt_tokens t where t.retrato_image_id = a.id),
      'usos_avatar', (select count(*) from characters c where c.avatar_image_id = a.id),
      'usos_companheiro', (select count(*) from characters c where c.companion_image_id = a.id),
      'usos_chat', (
        select count(*) from table_logs l
        where l.campaign_id = a.campaign_id and l.type = 'chat' and l.deleted_at is null
          and l.payload->>'imagemId' = a.id::text
      ),
      -- A mensagem mais recente que usa o arquivo: quem e quando.
      'chat', (
        select jsonb_build_object(
          'autor', coalesce(nullif(l.payload->>'characterNome', ''), l.payload->>'autorNome'),
          'em', l.created_at)
        from table_logs l
        where l.campaign_id = a.campaign_id and l.type = 'chat' and l.deleted_at is null
          and l.payload->>'imagemId' = a.id::text
        order by l.created_at desc limit 1
      ),
      'avatar_de', (select string_agg(c.name, ', ' order by c.name) from characters c where c.avatar_image_id = a.id),
      'companheiro_de', (select string_agg(c.name, ', ' order by c.name) from characters c where c.companion_image_id = a.id),
      'retrato_de', (select string_agg(t.nome, ', ' order by t.nome) from vtt_tokens t where t.retrato_image_id = a.id)
    ) order by a.created_at desc)
    from vtt_image_assets a
    where a.campaign_id = p_campaign_id and a.estado = 'ready'
      and (v_narrador or a.uploaded_by = v_user)
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.read_vtt_campaign_images(uuid) from public, anon;
grant execute on function public.read_vtt_campaign_images(uuid) to authenticated;

create or replace function public.vtt_asset_assinavel_para(p_asset_id uuid, p_user_id uuid default auth.uid())
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1 from vtt_image_assets a
    where a.id = p_asset_id
      and a.estado = 'ready'
      and (
        is_campaign_owner(a.campaign_id, p_user_id)
        or (
          is_campaign_member(a.campaign_id, p_user_id)
          and (
            -- Quem enviou o arquivo (aba Imagens do jogador).
            a.uploaded_by = p_user_id
            or exists (
              select 1 from vtt_scene_images si
              where si.image_id = a.id
                and si.visivel
                and vtt_pode_ver_cena(si.scene_id, p_user_id)
                and vtt_camada_cena_visivel(
                      si.scene_id,
                      case when si.papel = 'fundo' then 'imagemFundo' else 'tiles' end)
            )
            or exists (
              select 1 from vtt_tokens t
              where t.retrato_image_id = a.id
                and t.visivel and (
                  is_campaign_owner(t.campaign_id, p_user_id)
                  or vtt_pode_ver_cena(t.scene_id, p_user_id))
            )
            or exists (
              select 1 from characters c
              where c.avatar_image_id = a.id
                and can_read_character(c.id, p_user_id)
            )
            or exists (
              select 1 from characters c
              where c.companion_image_id = a.id
                and can_read_character(c.id, p_user_id)
            )
            or exists (
              select 1 from vtt_tokens t
              join characters c on c.id = t.character_id
              where c.avatar_image_id = a.id
                and t.retrato_image_id is null
                and t.retrato_url is null
                and t.visivel and (
                  is_campaign_owner(t.campaign_id, p_user_id)
                  or vtt_pode_ver_cena(t.scene_id, p_user_id))
            )
            or exists (
              select 1 from table_logs l
              where l.campaign_id = a.campaign_id
                and l.type = 'chat'
                and l.deleted_at is null
                and l.payload->>'imagemId' = a.id::text
                and (l.visibility = 'public' or l.created_by_user_id = p_user_id)
            )
          )
        )
      )
  );
$function$;

create or replace function public.vtt_excluir_imagem_da_campanha(p_campaign_id uuid, p_asset_id uuid)
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_narrador boolean := is_campaign_owner(p_campaign_id);
  v_asset vtt_image_assets%rowtype;
begin
  if not v_narrador and not is_campaign_member(p_campaign_id, v_user) then
    raise exception 'Sem acesso.' using errcode = 'insufficient_privilege';
  end if;

  select * into v_asset
  from vtt_image_assets
  where id = p_asset_id and campaign_id = p_campaign_id
  for update;

  if v_asset.id is null then
    raise exception 'Imagem não encontrada nesta campanha.' using errcode = 'no_data_found';
  end if;

  if not v_narrador then
    if v_asset.uploaded_by is distinct from v_user then
      raise exception 'Sem acesso.' using errcode = 'insufficient_privilege';
    end if;
    -- Todo uso tem que ser da própria pessoa.
    if exists (select 1 from vtt_scene_images si where si.image_id = v_asset.id)
       or exists (select 1 from characters c
                   where (c.avatar_image_id = v_asset.id or c.companion_image_id = v_asset.id)
                     and c.owner_id is distinct from v_user)
       or exists (select 1 from vtt_tokens t
                   left join characters c on c.id = t.character_id
                   where t.retrato_image_id = v_asset.id
                     and c.owner_id is distinct from v_user)
       or exists (select 1 from table_logs l
                   where l.campaign_id = p_campaign_id and l.type = 'chat'
                     and l.payload->>'imagemId' = v_asset.id::text
                     and l.created_by_user_id is distinct from v_user)
    then
      raise exception 'O narrador ou outra pessoa da mesa também usa esta imagem.'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  if v_asset.estado = 'deleting' then
    return v_asset.storage_path;
  end if;

  perform set_config('vtt.cascata_imagem', 'on', true);
  delete from vtt_scene_images where image_id = v_asset.id;
  update vtt_tokens set retrato_image_id = null where retrato_image_id = v_asset.id;
  update characters set avatar_image_id = null where avatar_image_id = v_asset.id;
  update characters set companion_image_id = null where companion_image_id = v_asset.id;
  update table_logs
     set payload = (payload - 'imagemId' - 'imagemLargura' - 'imagemAltura') || '{"imagemRemovida": true}'::jsonb
   where campaign_id = p_campaign_id and type = 'chat'
     and payload->>'imagemId' = v_asset.id::text;
  perform set_config('vtt.cascata_imagem', 'off', true);

  update vtt_image_assets
     set estado = 'deleting', updated_at = now()
   where id = v_asset.id;

  return v_asset.storage_path;
end;
$function$;

commit;

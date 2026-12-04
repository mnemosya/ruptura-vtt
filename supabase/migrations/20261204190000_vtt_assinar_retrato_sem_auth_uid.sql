-- Retrato de token alheio sumia para jogador: a assinatura roda com a
-- credencial de serviço (auth.uid() nulo), e vtt_token_visivel_para só
-- aceita jogador quando check_user_id = auth.uid(). Aqui a checagem do
-- token não depende de auth.uid(): token visível numa cena que a pessoa
-- pode ver. O retrato não revela posição; a luz continua valendo no mapa.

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
            exists (
              select 1 from vtt_scene_images si
              where si.image_id = a.id
                and si.visivel
                and vtt_pode_ver_cena(si.scene_id, p_user_id)
                and vtt_camada_cena_visivel(
                      si.scene_id,
                      case when si.papel = 'fundo' then 'imagemFundo' else 'tiles' end)
            )
            -- Retrato próprio de um token que esta pessoa enxerga.
            or exists (
              select 1 from vtt_tokens t
              where t.retrato_image_id = a.id
                and t.visivel and (
                  is_campaign_owner(t.campaign_id, p_user_id)
                  or vtt_pode_ver_cena(t.scene_id, p_user_id))
            )
            -- Avatar de ficha que esta pessoa pode ler.
            or exists (
              select 1 from characters c
              where c.avatar_image_id = a.id
                and can_read_character(c.id, p_user_id)
            )
            -- Companheiro de caça de uma ficha que esta pessoa pode ler.
            or exists (
              select 1 from characters c
              where c.companion_image_id = a.id
                and can_read_character(c.id, p_user_id)
            )
            -- Avatar HERDADO por um token visível.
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
            -- Imagem de mensagem do chat que esta pessoa enxerga.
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

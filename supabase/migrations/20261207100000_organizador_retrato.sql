-- Organizador: retrato da página de PN sem ficha.
--
-- A página com ficha mostra o retrato da ficha; sem ficha, o narrador
-- escolhe uma imagem da campanha. A coleta de arquivos sem uso passa a
-- contar esse retrato e também a foto do handout (`handout.f.foto`),
-- que a fase 6 guardou sem marcar como uso.

begin;

alter table public.campaign_narrative_entries
  add column if not exists retrato_image_id uuid references public.vtt_image_assets(id) on delete set null;

create or replace function public.vtt_coletar_imagens_sem_uso(p_carencia interval default '01:00:00'::interval)
 returns table(storage_path text)
 language sql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
  update vtt_image_assets a
     set estado = 'deleting', updated_at = now()
   where a.estado = 'ready'
     and a.updated_at < now() - p_carencia
     and not exists (select 1 from vtt_scene_images si where si.image_id = a.id)
     and not exists (select 1 from vtt_tokens t where t.retrato_image_id = a.id)
     and not exists (select 1 from characters c where c.avatar_image_id = a.id)
     and not exists (select 1 from characters c where c.companion_image_id = a.id)
     and not exists (
       select 1 from campaign_narrative_entries e
        where e.campaign_id = a.campaign_id
          and e.blocos is not null and e.blocos::text like '%"assetId"%'
          and jsonb_path_exists(e.blocos, '$.** ? (@.type == "imagem" && @.attrs.assetId == $id)',
                                jsonb_build_object('id', a.id::text))
     )
     -- Retrato de PN sem ficha e foto de handout.
     and not exists (select 1 from campaign_narrative_entries e where e.retrato_image_id = a.id)
     and not exists (
       select 1 from campaign_narrative_entries e
        where e.campaign_id = a.campaign_id and e.handout->'f'->>'foto' = a.id::text
     )
  returning a.storage_path;
$function$;

revoke all on function public.vtt_coletar_imagens_sem_uso(interval) from public, anon, authenticated;
grant execute on function public.vtt_coletar_imagens_sem_uso(interval) to service_role;

commit;

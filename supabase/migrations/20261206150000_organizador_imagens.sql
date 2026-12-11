-- Organizador, fase 2: imagens dentro das páginas.
--
-- O bloco de imagem guarda o id do arquivo da campanha
-- (`vtt_image_assets`) em `blocos`. Para a coleta de arquivos sem uso,
-- isso é USO: sem esta linha, a primeira passada apagaria as imagens
-- das páginas (inclusive das que estão na lixeira, que ainda podem
-- voltar). A busca é por caminho JSON em qualquer profundidade, porque
-- a imagem pode estar dentro de um bloco Recolher.

begin;

create index if not exists campaign_narrative_entries_com_imagem_idx
  on public.campaign_narrative_entries (campaign_id)
  where blocos is not null and blocos::text like '%"assetId"%';

create or replace function public.vtt_coletar_imagens_sem_uso(p_carencia interval default '01:00:00'::interval)
 returns table(storage_path text)
 language sql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
  update vtt_image_assets a
     set estado = 'deleting', updated_at = now()
   where a.estado = 'ready'
     -- Carência: um arquivo recém-promovido pode estar entre o upload e
     -- a criação do uso num fluxo que ainda não terminou.
     and a.updated_at < now() - p_carencia
     and not exists (select 1 from vtt_scene_images si where si.image_id = a.id)
     and not exists (select 1 from vtt_tokens t where t.retrato_image_id = a.id)
     -- 0104: avatar de ficha é USO.
     and not exists (select 1 from characters c where c.avatar_image_id = a.id)
     -- Companheiro de caça também é uso.
     and not exists (select 1 from characters c where c.companion_image_id = a.id)
     -- Imagem numa página do Organizador (fora ou dentro da lixeira).
     and not exists (
       select 1 from campaign_narrative_entries e
        where e.campaign_id = a.campaign_id
          and e.blocos is not null and e.blocos::text like '%"assetId"%'
          and jsonb_path_exists(e.blocos, '$.** ? (@.type == "imagem" && @.attrs.assetId == $id)',
                                jsonb_build_object('id', a.id::text))
     )
  returning a.storage_path;
$function$;

revoke all on function public.vtt_coletar_imagens_sem_uso(interval) from public, anon, authenticated;
grant execute on function public.vtt_coletar_imagens_sem_uso(interval) to service_role;

commit;

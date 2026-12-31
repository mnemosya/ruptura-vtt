-- Permissão de imagem em lote.
--
-- `vtt_asset_assinavel_para` responde por UM arquivo. As telas que
-- mostram muitas imagens (Campanhas, Personagens, biblioteca, chat)
-- chamavam a função uma vez por arquivo: 30 retratos, 30 idas ao banco.
--
-- Esta função recebe a lista e devolve os ids que a pessoa pode ver,
-- numa ida só. A REGRA não é copiada: cada id passa pela mesma
-- `vtt_asset_assinavel_para`, então mudar a regra lá muda aqui.
--
-- Só o servidor chama (service_role), como a função de um arquivo.

create or replace function public.vtt_assets_assinaveis_para(p_asset_ids uuid[], p_user_id uuid)
returns setof uuid
language sql
stable security definer
set search_path = public, pg_temp
as $$
  select id
    from (select distinct unnest(p_asset_ids) as id) pedidos
   where public.vtt_asset_assinavel_para(id, p_user_id);
$$;

revoke all on function public.vtt_assets_assinaveis_para(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.vtt_assets_assinaveis_para(uuid[], uuid) to service_role;

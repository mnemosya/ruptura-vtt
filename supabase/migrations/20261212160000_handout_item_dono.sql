-- Handout de item: só um personagem leva o objeto.
--
-- Quem está com o item é quem tem, no inventário da ficha, a instância com
-- `origemHandout` = id do handout (lib/campaign/handoutItem.ts). O jogador
-- não lê as fichas dos outros, então esta função responde por ele: só para
-- quem tem o handout (ou para o narrador), e só o personagem e o nome.
-- A ficha é a fonte: descartar o item da mochila já o deixa livre.

create or replace function public.handout_item_dono(p_entry uuid)
returns table (character_id uuid, nome text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare cid uuid;
begin
  select e.campaign_id into cid from public.campaign_narrative_entries e
   where e.id = p_entry and e.tipo = 'handout';
  if cid is null then return; end if;
  if not public.is_campaign_owner(cid) and not exists (
    select 1 from public.campaign_handout_posse p
     where p.entry_id = p_entry and p.character_id in (select public.handout_meus_pjs(cid))
  ) then return; end if;
  return query
    select c.id, c.name
      from public.campaign_handout_posse p
      join public.characters c on c.id = p.character_id
     where p.entry_id = p_entry
       and exists (select 1 from jsonb_array_elements(coalesce(c.payload->'inventario', '[]'::jsonb)) i
                    where i->>'origemHandout' = p_entry::text)
     limit 1;
end $$;
revoke all on function public.handout_item_dono(uuid) from public, anon;
grant execute on function public.handout_item_dono(uuid) to authenticated;

-- Remove o Bando (aba, inventário compartilhado e transferências).
drop function if exists public.atomic_crew_item_transfer(uuid,uuid,text,jsonb,jsonb,jsonb,uuid,jsonb,jsonb);
drop function if exists public.save_campaign_crew(uuid,jsonb,integer);
drop function if exists public.transfer_crew_aretz(uuid,uuid,integer,boolean);
drop function if exists public.upsert_crew_inventory_munition(uuid,text,jsonb);
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='campaign_crews') then
    alter publication supabase_realtime drop table public.campaign_crews;
  end if;
end $$;
drop table if exists public.campaign_crews;
drop table if exists public.campaign_inventory_items;

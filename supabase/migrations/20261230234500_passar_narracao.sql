-- Configurações da mesa > Gerenciar > Passar a narração.
--
-- O dono não consegue trocar `owner_id` por UPDATE direto: a RLS
-- `campaigns_owner_update` exige que a linha continue dele. A troca
-- passa por esta função, que confere quem pede e quem recebe.
--
-- Quem narrava continua na campanha, como jogador. Quem assume precisa
-- já ser participante ativo.

create or replace function public.passar_narracao_da_campanha(
  p_campaign_id uuid,
  p_user_id uuid
) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_antigo uuid := auth.uid();
begin
  if v_antigo is null or not is_campaign_owner(p_campaign_id) then
    raise exception 'Só o narrador passa a narração.' using errcode = 'insufficient_privilege';
  end if;
  if p_user_id = v_antigo then
    raise exception 'Você já narra esta campanha.' using errcode = 'check_violation';
  end if;
  if not exists (
    select 1 from campaign_members
     where campaign_id = p_campaign_id and user_id = p_user_id and status = 'active'
  ) then
    raise exception 'Essa pessoa não participa da campanha.' using errcode = 'check_violation';
  end if;

  update campaigns set owner_id = p_user_id where id = p_campaign_id;

  update campaign_members
     set role = 'owner', updated_at = now()
   where campaign_id = p_campaign_id and user_id = p_user_id;

  insert into campaign_members (campaign_id, user_id, role, status)
  values (p_campaign_id, v_antigo, 'player', 'active')
  on conflict (campaign_id, user_id)
  do update set role = 'player', status = 'active', updated_at = now();
end;
$$;

revoke all on function public.passar_narracao_da_campanha(uuid, uuid) from public, anon;
grant execute on function public.passar_narracao_da_campanha(uuid, uuid) to authenticated;

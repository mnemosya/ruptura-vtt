-- Configurações da mesa > Gerenciar > Excluir campanha.
--
-- O DELETE direto em `campaigns` falha quando a campanha tem personagem
-- com jogador no controle: a exclusão deixa o personagem sem campanha
-- (`characters.campaign_id` vira null) e `character_controllers` ainda
-- aponta para o par (personagem, campanha). O narrador não apaga essas
-- linhas pela RLS, então a exclusão passa por esta função.
--
-- Os personagens não são apagados: ficam sem campanha, na conta de quem
-- os criou. O nome é conferido aqui também, como na exclusão de pasta.

create or replace function public.excluir_campanha(
  p_campaign_id uuid,
  p_nome_confirmacao text
) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_nome text;
begin
  if auth.uid() is null or not is_campaign_owner(p_campaign_id) then
    raise exception 'Só o narrador exclui a campanha.' using errcode = 'insufficient_privilege';
  end if;
  select name into v_nome from campaigns where id = p_campaign_id;
  if btrim(coalesce(p_nome_confirmacao, '')) <> btrim(v_nome) then
    raise exception 'O nome digitado não é o da campanha.' using errcode = 'check_violation';
  end if;

  delete from character_controllers where campaign_id = p_campaign_id;
  delete from campaigns where id = p_campaign_id;
end;
$$;

revoke all on function public.excluir_campanha(uuid, text) from public, anon;
grant execute on function public.excluir_campanha(uuid, text) to authenticated;

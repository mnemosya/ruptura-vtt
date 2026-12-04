-- "Trazer existente": a lista passa a devolver o avatar de cada
-- personagem (imagem da biblioteca da campanha de origem, ou o avatar
-- pessoal de quem está sem campanha), para a janela mostrar a cara em
-- vez de só a sigla. O tipo de retorno muda: drop + create.

drop function if exists public.listar_personagens_para_trazer(uuid);

create function public.listar_personagens_para_trazer(p_campaign_id uuid)
returns table (
  character_id uuid, nome text, payload jsonb, origem_campaign_id uuid, origem_nome text,
  atualizado_em timestamptz, avatar_image_id uuid, avatar_path text
)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'É necessário estar autenticado.' using errcode = 'insufficient_privilege';
  end if;
  if not is_campaign_member(p_campaign_id, v_uid) then
    raise exception 'Você não é participante ativo desta campanha.' using errcode = 'insufficient_privilege';
  end if;
  return query
    select c.id, c.name, c.payload, c.campaign_id, cp.name, c.updated_at, c.avatar_image_id, c.avatar_path
      from characters c
      left join campaigns cp on cp.id = c.campaign_id
     where c.owner_id = v_uid
       and c.archived_at is null
       and c.campaign_id is distinct from p_campaign_id
       and not coalesce((c.payload->>'criacao_pendente')::boolean, false)
     order by cp.name nulls last, c.updated_at desc;
end;
$$;

revoke all on function public.listar_personagens_para_trazer(uuid) from public, anon;
grant execute on function public.listar_personagens_para_trazer(uuid) to authenticated;

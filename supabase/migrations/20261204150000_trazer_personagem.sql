-- Trazer personagem para a campanha.
--
-- 1. `listar_personagens_para_trazer`: os personagens da conta (dono)
--    fora da campanha de destino — de outra campanha ou sem campanha —,
--    com o nome da campanha de origem. Só quem participa do destino.
-- 2. `trazer_personagem_para_campanha`: cria uma CÓPIA do personagem na
--    campanha de destino. O original fica onde está. Narrador traz direto;
--    jogador também, e recebe o controle da cópia (igual ao "Em branco").
--    Cópia de PN feita por jogador perde a marca de PN: PN é do narrador.
-- 3. `entrar_personagem_na_campanha`: o personagem SEM campanha entra
--    direto na campanha (sem pedido ao narrador). O dono vira
--    controlador quando não é o narrador. Substitui o caminho
--    `solicitar_entrada_personagem` + `aceitar_pedido_personagem`, que
--    continuam existindo só para pedidos antigos.

-- ---------------------------------------------------------------------
-- 1. Lista
-- ---------------------------------------------------------------------
create or replace function public.listar_personagens_para_trazer(p_campaign_id uuid)
returns table (character_id uuid, nome text, payload jsonb, origem_campaign_id uuid, origem_nome text, atualizado_em timestamptz)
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
    select c.id, c.name, c.payload, c.campaign_id, cp.name, c.updated_at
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

-- ---------------------------------------------------------------------
-- 2. Cópia
-- ---------------------------------------------------------------------
create or replace function public.trazer_personagem_para_campanha(p_character_id uuid, p_campaign_id uuid)
returns characters
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_origem characters%rowtype;
  v_narrador boolean;
  v_payload jsonb;
  v_new characters;
begin
  if v_uid is null then
    raise exception 'É necessário estar autenticado.' using errcode = 'insufficient_privilege';
  end if;
  select * into v_origem from characters where id = p_character_id;
  if not found or v_origem.owner_id is distinct from v_uid then
    raise exception 'Personagem não encontrado.' using errcode = 'no_data_found';
  end if;
  if v_origem.archived_at is not null then
    raise exception 'Este personagem está arquivado.' using errcode = '22023';
  end if;
  if coalesce((v_origem.payload->>'criacao_pendente')::boolean, false) then
    raise exception 'Conclua a criação do personagem antes de trazê-lo.' using errcode = '22023';
  end if;
  if v_origem.campaign_id is not distinct from p_campaign_id then
    raise exception 'Este personagem já está nesta campanha.' using errcode = '22023';
  end if;
  if not is_campaign_member(p_campaign_id, v_uid) then
    raise exception 'Você não é participante ativo desta campanha.' using errcode = 'insufficient_privilege';
  end if;

  v_narrador := is_campaign_owner(p_campaign_id, v_uid);
  v_payload := v_origem.payload;
  if not v_narrador and v_payload->'metadados'->>'tipo_personagem' = 'pn' then
    v_payload := jsonb_set(v_payload, '{metadados}', (v_payload->'metadados') - 'tipo_personagem');
  end if;

  insert into characters (name, status, payload, campaign_id, owner_id, owner_label)
  values (v_origem.name, v_origem.status, v_payload, p_campaign_id, v_uid, v_origem.owner_label)
  returning * into v_new;

  if not v_narrador then
    insert into character_controllers (character_id, campaign_id, user_id, granted_by)
    values (v_new.id, p_campaign_id, v_uid, v_uid)
    on conflict (character_id, user_id) do nothing;
  end if;
  return v_new;
end;
$$;

revoke all on function public.trazer_personagem_para_campanha(uuid, uuid) from public, anon;
grant execute on function public.trazer_personagem_para_campanha(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Personagem sem campanha entra direto
-- ---------------------------------------------------------------------
create or replace function public.entrar_personagem_na_campanha(p_character_id uuid, p_campaign_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_char characters%rowtype;
begin
  select * into v_char from characters where id = p_character_id for update;
  if not found or v_char.owner_id is distinct from v_uid then
    raise exception 'Personagem não encontrado.' using errcode = 'no_data_found';
  end if;
  if v_char.campaign_id is not null then
    raise exception 'Este personagem já está numa campanha.' using errcode = '22023';
  end if;
  if v_char.archived_at is not null then
    raise exception 'Este personagem está arquivado.' using errcode = '22023';
  end if;
  if coalesce((v_char.payload->>'criacao_pendente')::boolean, false) then
    raise exception 'Conclua a criação do personagem antes de enviá-lo.' using errcode = '22023';
  end if;
  if not is_campaign_member(p_campaign_id, v_uid) then
    raise exception 'Você não é participante ativo desta campanha.' using errcode = 'insufficient_privilege';
  end if;

  update characters
     set campaign_id = p_campaign_id, pending_campaign_id = null, pending_requested_at = null, updated_at = now()
   where id = p_character_id;
  if not is_campaign_owner(p_campaign_id, v_uid) then
    insert into character_controllers (character_id, campaign_id, user_id, granted_by)
    values (p_character_id, p_campaign_id, v_uid, v_uid)
    on conflict (character_id, user_id) do nothing;
  end if;
end;
$$;

revoke all on function public.entrar_personagem_na_campanha(uuid, uuid) from public, anon;
grant execute on function public.entrar_personagem_na_campanha(uuid, uuid) to authenticated;

-- Pontos de Interesse da cena (capítulo 18, Investigação): o narrador põe,
-- nomeia e esconde; o jogador só enxerga os visíveis.
-- A cópia de cena (`duplicate_vtt_scene`) ainda não leva os pontos.
begin;

create table public.vtt_pontos (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null,
  campaign_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  q numeric not null check (abs(q) <= 10000),
  r numeric not null check (abs(r) <= 10000),
  visivel boolean not null default false,
  revision integer not null default 1,
  criador_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint vtt_pontos_scene_fk foreign key (scene_id, campaign_id)
    references public.vtt_scenes(id, campaign_id) on delete cascade
);
create index vtt_pontos_scene_idx on public.vtt_pontos (scene_id, created_at);

create function public.vtt_validar_ponto() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.scene_id <> old.scene_id or new.campaign_id <> old.campaign_id or new.criador_id <> old.criador_id then
      raise exception 'Não é possível mudar a cena de um Ponto de Interesse.' using errcode = '42501';
    end if;
    new.revision := old.revision + 1;
  else
    -- Uma inserção por vez na cena: duas juntas não passam do limite.
    perform pg_advisory_xact_lock(hashtextextended('ponto:' || new.scene_id::text, 0));
    if (select count(*) from public.vtt_pontos where scene_id = new.scene_id) >= 200 then
      raise exception 'Esta cena atingiu o limite de 200 Pontos de Interesse.' using errcode = 'check_violation';
    end if;
  end if;
  new.nome := btrim(new.nome);
  return new;
end $$;
create trigger vtt_validar_ponto before insert or update on public.vtt_pontos
  for each row execute function public.vtt_validar_ponto();
create trigger vtt_congela_vtt_pontos before insert or update or delete on public.vtt_pontos
  for each row execute function public.vtt_recusar_escrita_em_cena_arquivada();

alter table public.vtt_pontos enable row level security;
revoke all on public.vtt_pontos from anon, authenticated;
grant select, insert, delete on public.vtt_pontos to authenticated;
grant update (nome, q, r, visivel) on public.vtt_pontos to authenticated;

-- O escondido é só do narrador.
create policy vtt_pontos_select on public.vtt_pontos for select to authenticated
  using (public.vtt_pode_ver_cena(scene_id) and (visivel or public.is_campaign_owner(campaign_id)));
create policy vtt_pontos_insert on public.vtt_pontos for insert to authenticated
  with check (public.is_campaign_owner(campaign_id) and criador_id = (select auth.uid()));
create policy vtt_pontos_update on public.vtt_pontos for update to authenticated
  using (public.is_campaign_owner(campaign_id)) with check (public.is_campaign_owner(campaign_id));
create policy vtt_pontos_delete on public.vtt_pontos for delete to authenticated
  using (public.is_campaign_owner(campaign_id));

-- Aviso de mudança sem conteúdo: a leitura, com RLS, decide o que cada um vê.
create function public.vtt_pontos_canal_autorizado(p_topic text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.vtt_scenes s
    where s.id = (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):scene:([0-9a-fA-F-]{36}):vtt:pontos-changed$'))[2]::uuid
      and s.campaign_id = (regexp_match(p_topic, '^campaign:([0-9a-fA-F-]{36}):scene:([0-9a-fA-F-]{36}):vtt:pontos-changed$'))[1]::uuid
      and public.vtt_pode_ver_cena(s.id)
  );
$$;
revoke all on function public.vtt_pontos_canal_autorizado(text) from public;
grant execute on function public.vtt_pontos_canal_autorizado(text) to authenticated;

create policy campaign_members_receive_pontos_changed_channel
on realtime.messages for select to authenticated
using (public.vtt_pontos_canal_autorizado(realtime.topic()));

create function public.vtt_avisar_pontos_alterados() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_linha public.vtt_pontos;
begin
  if tg_op = 'DELETE' then v_linha := old; else v_linha := new; end if;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', v_linha.scene_id::text),
    'pontos_changed',
    'campaign:' || v_linha.campaign_id::text || ':scene:' || v_linha.scene_id::text || ':vtt:pontos-changed',
    true
  );
  return null;
end $$;
create trigger vtt_avisar_pontos_alterados after insert or update or delete on public.vtt_pontos
  for each row execute function public.vtt_avisar_pontos_alterados();

commit;

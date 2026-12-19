-- =====================================================================
-- Paredes à vista ou invisíveis no jogo, por cena
--
-- Quando o mapa já vem desenhado na imagem, os traços só mecanizam: impedem
-- a passagem e tapam a visão sem aparecer. Só o narrador muda. Cena
-- duplicada herda o switch.
-- =====================================================================
begin;

alter table public.vtt_scenes add column paredes_visiveis boolean not null default true;
grant select (paredes_visiveis) on public.vtt_scenes to authenticated;
comment on column public.vtt_scenes.paredes_visiveis is
  'Paredes à vista no jogo. Desligado quando o mapa já vem desenhado na imagem: os traços só mecanizam (bloqueiam) sem aparecer.';

-- Cena duplicada leva o switch da original.
create function public.vtt_herdar_paredes_visiveis() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.duplicated_from_id is not null then
    select paredes_visiveis into new.paredes_visiveis from public.vtt_scenes where id = new.duplicated_from_id;
    new.paredes_visiveis := coalesce(new.paredes_visiveis, true);
  end if;
  return new;
end $$;
create trigger vtt_herdar_paredes_visiveis before insert on public.vtt_scenes
  for each row execute function public.vtt_herdar_paredes_visiveis();

create function public.vtt_definir_paredes_visiveis(p_scene_id uuid, p_visiveis boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_campanha uuid;
begin
  select campaign_id into v_campanha from public.vtt_scenes where id = p_scene_id;
  if v_campanha is null then
    raise exception 'Cena não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.is_campaign_owner(v_campanha, auth.uid()) or not public.vtt_pode_interagir_cena(p_scene_id) then
    raise exception 'Só o narrador muda as paredes.' using errcode = '42501';
  end if;
  update public.vtt_scenes set paredes_visiveis = coalesce(p_visiveis, true) where id = p_scene_id;
  perform realtime.send(
    jsonb_build_object('v', 1, 'sceneId', p_scene_id::text),
    'walls_changed',
    'campaign:' || v_campanha::text || ':scene:' || p_scene_id::text || ':vtt:walls-changed',
    true
  );
  return coalesce(p_visiveis, true);
end $$;
revoke all on function public.vtt_definir_paredes_visiveis(uuid, boolean) from public, anon;
grant execute on function public.vtt_definir_paredes_visiveis(uuid, boolean) to authenticated;
revoke all on function public.vtt_herdar_paredes_visiveis() from public, anon, authenticated;

commit;

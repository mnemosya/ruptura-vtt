-- =====================================================================
-- Portas no jogo
--
-- Fora do Montar, a porta vira um ícone no mapa. O narrador põe qualquer
-- estado (aberta, fechada, trancada, secreta). O jogador abre e fecha uma
-- porta destrancada, e só com um token seu a até 1,5 m do meio dela.
-- A mudança chega à mesa pelo aviso das aberturas (walls_changed).
-- =====================================================================
begin;

create function public.vtt_usar_porta(p_abertura_id uuid, p_estado text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ab public.vtt_wall_openings;
  v_w  public.vtt_walls;
  v_a  jsonb;
  v_b  jsonb;
  v_ax double precision; v_ay double precision;
  v_bx double precision; v_by double precision;
  v_cx double precision; v_cy double precision;
begin
  select * into v_ab from public.vtt_wall_openings where id = p_abertura_id for update;
  if v_ab.id is null or v_ab.tipo <> 'porta' then
    raise exception 'Porta não encontrada.' using errcode = 'no_data_found';
  end if;
  if not public.vtt_pode_interagir_cena(v_ab.scene_id) then
    raise exception 'Sem acesso à cena.' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('aberta', 'fechada', 'trancada', 'secreta') then
    raise exception 'Estado de porta inválido.' using errcode = 'invalid_parameter_value';
  end if;
  if not public.is_campaign_owner(v_ab.campaign_id, auth.uid()) then
    -- Jogador só abre e fecha, e só com um token seu a até 1,5 m do meio da porta.
    if v_ab.estado not in ('aberta', 'fechada') or p_estado not in ('aberta', 'fechada') then
      raise exception 'Trancada.' using errcode = '42501';
    end if;
    select * into v_w from public.vtt_walls where id = v_ab.wall_id;
    v_a := v_w.pontos -> v_ab.segmento;
    v_b := v_w.pontos -> (v_ab.segmento + 1);
    v_ax := sqrt(3) * ((v_a->>'q')::double precision + (v_a->>'r')::double precision / 2);
    v_ay := 1.5 * (v_a->>'r')::double precision;
    v_bx := sqrt(3) * ((v_b->>'q')::double precision + (v_b->>'r')::double precision / 2);
    v_by := 1.5 * (v_b->>'r')::double precision;
    v_cx := v_ax + (v_bx - v_ax) * v_ab.t;
    v_cy := v_ay + (v_by - v_ay) * v_ab.t;
    if not exists (
      select 1 from public.vtt_tokens t
       where t.scene_id = v_ab.scene_id
         and public.can_move_vtt_token(t.id, auth.uid())
         and sqrt(power(sqrt(3) * ((t.q + t.offset_q) + (t.r + t.offset_r) / 2.0) - v_cx, 2)
                + power(1.5 * (t.r + t.offset_r) - v_cy, 2)) / sqrt(3) <= 1.5
    ) then
      raise exception 'A porta está fora do alcance.' using errcode = '42501';
    end if;
  end if;
  update public.vtt_wall_openings set estado = p_estado where id = p_abertura_id returning * into v_ab;
  return jsonb_build_object('id', v_ab.id, 'estado', v_ab.estado, 'revision', v_ab.revision);
end $$;
revoke all on function public.vtt_usar_porta(uuid, text) from public, anon;
grant execute on function public.vtt_usar_porta(uuid, text) to authenticated;
comment on function public.vtt_usar_porta(uuid, text) is
  'Porta no jogo: o narrador põe qualquer estado; o jogador abre e fecha uma porta destrancada ao alcance de um token seu.';

commit;

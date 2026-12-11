begin;

alter table public.vtt_objects add column trancada boolean not null default false,
  add constraint vtt_objects_fechadura_check check (
    not trancada or (preset in ('porta', 'janela') and bloqueia_movimento)
  );

-- Mantém a projeção vigente (inclusive a filtragem de células por iluminação).
do $$
declare
  assinatura regprocedure;
  definicao text;
  campo constant text := '''bloqueia_movimento'', o.bloqueia_movimento';
begin
  foreach assinatura in array array['public.vtt_objeto_json(uuid)'::regprocedure,
                                    'public.read_vtt_scene_objects(uuid)'::regprocedure] loop
    definicao := pg_get_functiondef(assinatura);
    if strpos(definicao, campo) = 0 then raise exception 'Projeção de objeto desconhecida: %', assinatura; end if;
    execute replace(definicao, campo, campo || ', ''trancada'', o.trancada');
  end loop;
end $$;

create function public.vtt_interagir_abertura(p_objeto uuid, p_revisao integer, p_acao text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  obj public.vtt_objects;
  narrador boolean;
begin
  select * into obj from public.vtt_objects where id = p_objeto for update;
  if auth.uid() is null or obj.id is null or obj.preset not in ('porta','janela')
     or not public.vtt_pode_interagir_cena(obj.scene_id) then
    raise exception 'Abertura indisponível.' using errcode = '42501';
  end if;
  narrador := public.is_campaign_owner(obj.campaign_id);
  if not narrador then
    if p_acao not in ('abrir','fechar') or not obj.visivel then
      raise exception 'Interação indisponível.' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.vtt_tokens t
      cross join lateral public.vtt_pegada_celulas(t.tamanho,t.orientacao,t.pegada_personalizada,t.q,t.r) h
      join public.vtt_object_cells c on c.object_id = obj.id
        and greatest(abs(h.q-c.q),abs(h.r-c.r),abs(h.q+h.r-c.q-c.r)) <= 1
      where t.scene_id = obj.scene_id and t.character_id is not null
        and public.can_move_vtt_token(t.id) and public.vtt_light_ponto_visivel(obj.scene_id,c.q,c.r)
    ) then raise exception 'Aproxime um personagem que você controla.' using errcode = '42501'; end if;
  end if;
  if p_acao is null or p_acao not in ('abrir','fechar','trancar','destrancar') then
    raise exception 'Interação inválida.';
  end if;
  if obj.revision is distinct from p_revisao then raise exception 'O objeto mudou. Tente novamente.'; end if;
  if obj.trancada and p_acao = 'abrir' then raise exception 'Está trancada.'; end if;

  update public.vtt_objects set
    bloqueia_movimento = case p_acao when 'abrir' then false when 'destrancar' then bloqueia_movimento else true end,
    trancada = case p_acao when 'trancar' then true when 'destrancar' then false else trancada end,
    revision = revision + 1, updated_at = now()
  where id = p_objeto returning * into obj;
  return jsonb_build_object('bloqueiaMovimento',obj.bloqueia_movimento,'trancada',obj.trancada,'revision',obj.revision);
end $$;
revoke all on function public.vtt_interagir_abertura(uuid,integer,text) from public, anon;
grant execute on function public.vtt_interagir_abertura(uuid,integer,text) to authenticated;
commit;

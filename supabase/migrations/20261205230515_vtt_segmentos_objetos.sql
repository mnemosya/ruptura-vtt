begin;

-- Cada célula leva só seu pedaço do eixo, inclusive nas leituras filtradas por luz.
alter table public.vtt_object_cells add column segmento numeric[],
  add constraint vtt_object_cells_segmento_check check (
    segmento is null or (
      array_ndims(segmento) = 1 and cardinality(segmento) = 4
      and array_position(segmento, null) is null
      and -2 <= all(segmento) and 2 >= all(segmento)
    )
  );

do $$
declare
  assinatura regprocedure;
  definicao text;
  campo constant text := 'jsonb_build_object(''q'', c.q, ''r'', c.r)';
  gravacao constant text := 'insert into vtt_object_cells (object_id, scene_id, q, r)
    values (p_object_id, p_scene_id, v_q, v_r)';
begin
  foreach assinatura in array array['public.vtt_objeto_json(uuid)'::regprocedure,
                                    'public.read_vtt_scene_objects(uuid)'::regprocedure] loop
    definicao := pg_get_functiondef(assinatura);
    if strpos(definicao, campo) = 0 then raise exception 'Projeção desconhecida: %', assinatura; end if;
    execute replace(definicao, campo, 'jsonb_strip_nulls(jsonb_build_object(''q'', c.q, ''r'', c.r, ''segmento'', c.segmento))');
  end loop;
  definicao := pg_get_functiondef('public.vtt_definir_celulas_objeto(uuid,uuid,jsonb)'::regprocedure);
  if strpos(definicao, gravacao) = 0 then raise exception 'Gravação de células desconhecida'; end if;
  execute replace(definicao, gravacao, $trecho$
    insert into vtt_object_cells (object_id, scene_id, q, r, segmento)
    values (p_object_id, p_scene_id, v_q, v_r,
      case when v_item ? 'segmento' then array(
        select valor::numeric from jsonb_array_elements(v_item -> 'segmento') valor
      ) end)$trecho$);
end $$;

commit;

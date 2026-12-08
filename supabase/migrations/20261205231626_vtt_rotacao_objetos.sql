begin;
alter table public.vtt_objects add column rotacao smallint not null default 0
  check (rotacao between 0 and 5);

do $$
declare
  assinatura regprocedure;
  definicao text;
  campo constant text := '''bloqueia_movimento'', o.bloqueia_movimento';
  posicao constant text := 'update public.vtt_objects set';
begin
  foreach assinatura in array array['public.vtt_objeto_json(uuid)'::regprocedure,
                                    'public.read_vtt_scene_objects(uuid)'::regprocedure] loop
    definicao := pg_get_functiondef(assinatura);
    if strpos(definicao, campo) = 0 then raise exception 'Projeção desconhecida'; end if;
    execute replace(definicao, campo, campo || ', ''rotacao'', o.rotacao');
  end loop;
  definicao := pg_get_functiondef('public.vtt_definir_celulas_objeto(uuid,uuid,jsonb)'::regprocedure);
  if strpos(definicao, posicao) = 0 then raise exception 'Escrita de posição desconhecida'; end if;
  execute replace(definicao, posicao, posicao || ' rotacao = coalesce((p_celulas ->> ''rotacao'')::smallint, rotacao),');
end $$;
commit;

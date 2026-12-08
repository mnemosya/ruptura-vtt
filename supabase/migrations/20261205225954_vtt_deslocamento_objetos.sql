begin;

alter table public.vtt_objects
  add column deslocamento_q double precision not null default 0,
  add column deslocamento_r double precision not null default 0,
  add constraint vtt_objects_deslocamento_na_celula check (
    abs(2 * deslocamento_q + deslocamento_r) <= 1.000001 and
    abs(deslocamento_q + 2 * deslocamento_r) <= 1.000001 and
    abs(deslocamento_q - deslocamento_r) <= 1.000001
  );

create or replace function public.vtt_definir_celulas_objeto(p_object_id uuid, p_scene_id uuid, p_celulas jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_scene vtt_scenes;
  v_item jsonb;
  v_q integer;
  v_r integer;
  v_q_min integer;
  v_n integer;
begin
  -- Um cliente antigo pode continuar enviando diretamente a lista de células.
  if jsonb_typeof(p_celulas) = 'object' then
    if jsonb_typeof(p_celulas #> '{deslocamento,q}') is distinct from 'number'
       or jsonb_typeof(p_celulas #> '{deslocamento,r}') is distinct from 'number' then
      raise exception 'Deslocamento do objeto inválido.' using errcode = 'invalid_parameter_value';
    end if;
    update public.vtt_objects set
      deslocamento_q = (p_celulas #>> '{deslocamento,q}')::double precision,
      deslocamento_r = (p_celulas #>> '{deslocamento,r}')::double precision
    where id = p_object_id and scene_id = p_scene_id;
    p_celulas := p_celulas -> 'celulas';
  end if;
  if p_celulas is null or jsonb_typeof(p_celulas) <> 'array' then
    raise exception 'Células do objeto inválidas.' using errcode = 'invalid_parameter_value';
  end if;
  v_n := jsonb_array_length(p_celulas);
  if v_n < 1 or v_n > 64 then
    raise exception 'Objeto precisa de 1 a 64 células (recebeu %).', v_n using errcode = 'invalid_parameter_value';
  end if;

  select * into v_scene from vtt_scenes where id = p_scene_id;
  if v_scene is null then
    raise exception 'Cena não encontrada.' using errcode = 'no_data_found';
  end if;

  delete from vtt_object_cells where object_id = p_object_id;

  for v_item in select value from jsonb_array_elements(p_celulas) loop
    if jsonb_typeof(v_item) <> 'object' or not (v_item ? 'q') or not (v_item ? 'r') then
      raise exception 'Célula do objeto malformada.' using errcode = 'invalid_parameter_value';
    end if;
    if (v_item ->> 'q') !~ '^-?[0-9]+$' or (v_item ->> 'r') !~ '^-?[0-9]+$' then
      raise exception 'Célula do objeto precisa de coordenadas inteiras.' using errcode = 'invalid_parameter_value';
    end if;
    v_q := (v_item ->> 'q')::integer;
    v_r := (v_item ->> 'r')::integer;

    -- Mesmos limites de `vtt_validar_pegada_em`: nunca deixar objeto
    -- fora do mapa, senão ele bloquearia célula que ninguém alcança.
    if v_r < 0 or v_r >= v_scene.altura then
      raise exception 'Objeto sai dos limites do mapa (célula %, %).', v_q, v_r using errcode = 'invalid_parameter_value';
    end if;
    v_q_min := -(v_r / 2);
    if v_q < v_q_min or v_q >= v_q_min + v_scene.largura then
      raise exception 'Objeto sai dos limites do mapa (célula %, %).', v_q, v_r using errcode = 'invalid_parameter_value';
    end if;

    -- `on conflict` absorve célula repetida no payload sem estourar.
    insert into vtt_object_cells (object_id, scene_id, q, r)
    values (p_object_id, p_scene_id, v_q, v_r)
    on conflict do nothing;
  end loop;
end;
$$;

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
    execute replace(definicao, campo, campo || ', ''deslocamento'', jsonb_build_object(''q'', o.deslocamento_q, ''r'', o.deslocamento_r)');
  end loop;
end $$;

commit;

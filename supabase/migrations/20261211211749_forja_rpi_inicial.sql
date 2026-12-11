-- O RPI da Forja é um registro da trajetória. Vida de Fachada eleva seu nível.
do $migration$
declare
  definicao text := pg_get_functiondef('public.complete_character_creation_v2(uuid,jsonb,text,text,uuid)'::regprocedure);
  antigo text := $body$if (v_traj->'rpi_forjado'->>'nivel') is distinct from '1' then
    raise exception 'Personagem novo começa com RPI Forjado de nível 1.' using errcode = '22023';
  end if;$body$;
  novo text := $body$if (v_traj->'rpi_forjado'->'nivel') is distinct from (
    select to_jsonb(coalesce(max(case q->>'pontos' when '2' then 3 when '1' then 2 else 1 end), 1))
    from jsonb_array_elements(coalesce(v_traj->'qualidades', '[]'::jsonb)) as q
    where q->>'quality_id' = 'vida_de_fachada'
  ) then
    raise exception 'O nível do RPI Forjado não corresponde às qualidades da criação.' using errcode = '22023';
  end if;$body$;
begin
  if position(antigo in definicao) = 0 then
    raise exception 'A validação do RPI na função de criação mudou. Revise esta migração.';
  end if;
  execute replace(definicao, antigo, novo);
end $migration$;

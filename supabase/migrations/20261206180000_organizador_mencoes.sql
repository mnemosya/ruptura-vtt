-- Organizador, fase 4: menções (PRD, Parte 3).
--
-- A menção mora no próprio documento (nó "mencao" com o id do alvo);
-- "Mencionada em" é uma consulta, não uma tabela a manter em dia.
-- Security invoker: o jogador só recebe as páginas que já pode ler
-- (regra 4.6), pela mesma política de leitura das páginas.
begin;

create or replace function public.narrativa_mencionada_em(p_campaign_id uuid, p_alvo uuid)
returns setof public.campaign_narrative_entries
language sql stable security invoker set search_path = public, pg_temp as $$
  select e.* from public.campaign_narrative_entries e
  where e.campaign_id = p_campaign_id and e.excluida_em is null and e.id <> p_alvo
    and e.blocos is not null
    and jsonb_path_exists(e.blocos, '$.** ? (@.type == "mencao" && @.attrs.id == $id)', jsonb_build_object('id', p_alvo::text))
  order by e.atualizado_em desc
  limit 200;
$$;
revoke all on function public.narrativa_mencionada_em(uuid, uuid) from public, anon;
grant execute on function public.narrativa_mencionada_em(uuid, uuid) to authenticated;

commit;

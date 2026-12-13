-- Atravessar o espaço de uma criatura (cap. 22, "Movimentando-se por
-- espaços ocupados"): move_vtt_token e move_vtt_tokens passam a recusar
-- só o DESTINO ocupado, não mais cada passo da rota. O custo dobrado é
-- contado no cliente; se um inimigo ativo barra a passagem, quem decide
-- é a mesa. Permissão, trava, revisão e adjacência não mudam.
--
-- Troca só a condição dentro das funções vigentes (0127) e falha se não
-- a encontrar, em vez de regravar o corpo inteiro.
do $mig$
declare
  v_antes text;
  v_depois text;
begin
  v_antes := pg_get_functiondef('public.move_vtt_token(uuid,jsonb,integer,numeric,numeric)'::regprocedure);
  v_depois := regexp_replace(v_antes, 'if i > 0 then(\s+for v_cell)', 'if i = v_n - 1 then\1');
  if v_depois = v_antes then
    raise exception 'move_vtt_token: condição de colisão não encontrada.';
  end if;
  v_depois := regexp_replace(v_depois, 'Colisão continua valendo em cada passo, fora dela(\s+)-- inclusive',
    'Passar por cima de outro token vale; parar em cima não,\1-- fora dela inclusive');
  execute v_depois;

  v_antes := pg_get_functiondef('public.move_vtt_tokens(jsonb)'::regprocedure);
  v_depois := regexp_replace(v_antes, 'if j > 0 then(\s+if exists)', 'if j = v_passos - 1 then\1');
  if v_depois = v_antes then
    raise exception 'move_vtt_tokens: condição de colisão não encontrada.';
  end if;
  execute v_depois;
end;
$mig$;

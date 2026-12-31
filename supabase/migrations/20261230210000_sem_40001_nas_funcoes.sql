-- Nenhuma função de negócio sinaliza conflito com SQLSTATE 40001 (de novo).
--
-- A 0155 já tinha feito esta limpeza, mas só trocava o código escrito por
-- nome (`serialization_failure`). Doze funções criadas depois voltaram a
-- usar o código, pelo número (`'40001'`) ou pelo nome. O PostgREST deste
-- projeto (14.5) repete sozinho, sem limite, a transação que falha com
-- 40001; a correção só existe a partir do PostgREST 16.
--
-- Troca as duas grafias por `check_violation` (23514), reescrevendo a
-- definição VIVA de cada função. A mensagem não muda: o app reconhece o
-- conflito pela mensagem, nunca pelo código.
--
-- Regra: conflito de revisão = `check_violation`. Nunca `40001`.
do $$
declare
  f record;
  padrao constant text := $re$(errcode\s*=\s*)'(?:40001|serialization_failure)'$re$;
begin
  for f in
    select p.oid
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prokind = 'f'
       and p.prosrc ~* padrao
  loop
    execute regexp_replace(pg_get_functiondef(f.oid), padrao, $rp$\1'check_violation'$rp$, 'gi');
  end loop;

  if exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prosrc ~* '40001|serialization_failure'
  ) then
    raise exception 'Ainda há função pública citando 40001 ou serialization_failure. Revise antes de seguir.';
  end if;
end;
$$;

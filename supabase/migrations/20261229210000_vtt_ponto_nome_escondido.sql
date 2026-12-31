-- O narrador pode manter o nome de um Ponto de Interesse só para si.
begin;
alter table public.vtt_pontos add column nome_escondido boolean not null default false;
grant update (nome_escondido) on public.vtt_pontos to authenticated;
commit;

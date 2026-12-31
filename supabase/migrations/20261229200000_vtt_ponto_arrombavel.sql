-- Arrombar num Ponto de Interesse é escolha do narrador, à parte do Desafio de Acesso.
begin;
alter table public.vtt_pontos add column arrombavel boolean not null default false;
grant update (arrombavel) on public.vtt_pontos to authenticated;
commit;

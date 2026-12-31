-- Ícone do Ponto de Interesse, escolhido pelo narrador (nome de um ícone do Lucide; nulo = o pino padrão).
begin;
alter table public.vtt_pontos add column icone text check (icone is null or icone ~ '^[A-Za-z0-9]{1,40}$');
grant update (icone) on public.vtt_pontos to authenticated;
commit;

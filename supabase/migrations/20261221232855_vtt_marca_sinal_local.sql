-- =====================================================================
-- Quinto sinal de marcação: LOCAL ("é aqui")
--
-- Só alarga a lista que `vtt_marks.sinal` aceita (0098). Nenhuma marca
-- existente muda.
-- =====================================================================
begin;

alter table public.vtt_marks drop constraint if exists vtt_marks_sinal_ck;
alter table public.vtt_marks
  add constraint vtt_marks_sinal_ck check (sinal in ('alvo', 'perigo', 'rota', 'nota', 'local'));

commit;

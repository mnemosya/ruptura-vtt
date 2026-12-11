begin;

alter table public.vtt_objects
  drop constraint vtt_objects_preset_check,
  add constraint vtt_objects_preset_check check (preset in (
    'muro', 'porta', 'janela', 'caixa', 'entulho', 'mesa',
    'veiculo', 'barricada', 'coluna', 'grade', 'personalizado'
  ));

commit;

-- Organizador, fase 5: a ficha que deixou de existir (PRD 5.7). A página
-- fica, com o último nome, e o cabeçalho avisa. A chave estrangeira já
-- solta a página (set null); este gatilho roda ANTES e deixa a marca.
begin;

alter table public.campaign_narrative_entries add column if not exists ficha_excluida boolean not null default false;

create or replace function public.narrativa_marcar_ficha_excluida()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.campaign_narrative_entries set ficha_excluida = true where character_id = old.id;
  return old;
end;
$$;
revoke all on function public.narrativa_marcar_ficha_excluida() from public, anon, authenticated;

drop trigger if exists characters_marca_pagina_do_organizador on public.characters;
create trigger characters_marca_pagina_do_organizador
  before delete on public.characters
  for each row execute function public.narrativa_marcar_ficha_excluida();

-- Associar de novo tira a marca.
create or replace function public.narrativa_ficha_reassociada()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.character_id is not null then new.ficha_excluida := false; end if;
  return new;
end;
$$;
drop trigger if exists narrativa_ficha_reassociada on public.campaign_narrative_entries;
create trigger narrativa_ficha_reassociada
  before update of character_id on public.campaign_narrative_entries
  for each row execute function public.narrativa_ficha_reassociada();

commit;

-- Configurações da mesa: os ajustes da campanha e o arquivamento.
--
-- `ajustes` guarda só o que o narrador mudou; o que não está lá vale o
-- padrão de `src/lib/campaign/ajustes.ts`. Um objeto só, em vez de uma
-- coluna por ajuste: ajuste novo não pede migração.
--
-- Quem grava é o dono, pela RLS `campaigns_owner_update` que já existe.
-- Os membros leem pela `campaigns_member_select`, e a mudança chega aos
-- outros pelo realtime de `campaigns`, que já está na publicação.
--
-- `archived_at`: campanha arquivada some de Minhas Campanhas e pode ser
-- restaurada. Nada é apagado.

alter table public.campaigns
  add column if not exists ajustes jsonb not null default '{}'::jsonb,
  add column if not exists archived_at timestamptz;

alter table public.campaigns
  drop constraint if exists campaigns_ajustes_objeto;
alter table public.campaigns
  add constraint campaigns_ajustes_objeto check (jsonb_typeof(ajustes) = 'object');

comment on column public.campaigns.ajustes is
  'Ajustes da mesa definidos pelo narrador (Configurações). Só as chaves alteradas; o padrão vive em src/lib/campaign/ajustes.ts.';
comment on column public.campaigns.archived_at is
  'Arquivada: some de Minhas Campanhas, continua íntegra e restaurável.';

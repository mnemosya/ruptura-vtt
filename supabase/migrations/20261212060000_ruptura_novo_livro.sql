-- Checkpoint privado de leitura. Nenhuma página do checkpoint é visível
-- nos consumidores até a ativação transacional da rodada validada.
create table public.ruptura_livro_paginas_lidas (
  pagina text primary key,
  processamento text not null,
  editado_em text not null,
  blocos jsonb not null,
  registrado_em timestamptz not null default now()
);
alter table public.ruptura_livro_paginas_lidas enable row level security;
revoke all on public.ruptura_livro_paginas_lidas from public, anon, authenticated;
grant select, insert, update on public.ruptura_livro_paginas_lidas to service_role;

-- Atualiza a biblioteca atual em uma transação, sob o mesmo bloqueio usado na reversão.
create table public.ruptura_livro_revisoes (
  revisao text primary key,
  anterior jsonb,
  documentos_antes jsonb not null,
  documentos_depois jsonb not null
);
alter table public.ruptura_livro_revisoes enable row level security;
revoke all on public.ruptura_livro_revisoes from public, anon, authenticated;
grant select, insert on public.ruptura_livro_revisoes to service_role;

create or replace function public.ativar_livro_ruptura(
  esperada text, revisao text, manifesto jsonb, documentos jsonb
) returns void
language plpgsql set search_path = public, pg_temp
as $$
declare
  pacote public.content_packs%rowtype;
  anterior jsonb;
  alterados integer;
  id_pacote constant text := 'notion-ruptura-v1-5';
begin
  perform pg_advisory_xact_lock(hashtext(id_pacote));
  select * into pacote from public.content_packs where id = id_pacote for update;
  if pacote.content_hash is distinct from esperada then
    raise exception 'A revisão publicada mudou durante a coleta';
  end if;
  if pacote.manifest->>'sincronizacaoPausada' = 'true' then
    raise exception 'A sincronização está pausada após a reversão';
  end if;
  if jsonb_typeof(documentos) is distinct from 'array' or jsonb_array_length(documentos) = 0 then
    raise exception 'Revisão vazia';
  end if;
  if (select count(distinct d->>'id') from jsonb_array_elements(documentos) as d) <> jsonb_array_length(documentos) then
    raise exception 'Documentos sem identidade ou repetidos';
  end if;

  -- Bloqueia edições concorrentes nos documentos que serão substituídos.
  perform d.id from public.content_documents d
    join jsonb_to_recordset(documentos) as n(id text) on n.id = d.id order by d.id for update of d;
  if exists (
    select 1 from jsonb_to_recordset(documentos) as n(id text, esperado text, content_type text, slug text)
    left join public.content_documents d on d.id = n.id
    where (d.id is null and n.esperado is not null) or
      (d.id is not null and (d.payload_hash is distinct from n.esperado or d.slug is distinct from n.slug
        or d.content_type::text is distinct from n.content_type))
  ) then
    raise exception 'Documento alterado durante a coleta';
  end if;

  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into anterior
    from public.content_documents d join jsonb_to_recordset(documentos) as n(id text) on d.id = n.id;
  insert into public.ruptura_livro_revisoes values (revisao, to_jsonb(pacote), anterior, documentos);

  insert into public.content_packs (id,name,version,status,content_hash,manifest)
    values (id_pacote,'Ruptura v1.5 — Novo Livro','1.5','published',revisao,manifesto)
    on conflict (id) do update set content_hash=excluded.content_hash, status=excluded.status,
      manifest=excluded.manifest, updated_at=now();

  insert into public.content_documents
    (id,content_type,slug,nome,status,version,source_pack_id,source_pack_version,payload,payload_hash)
  select n.id,n.content_type,n.slug,n.nome,'published','1.5',id_pacote,'1.5',n.payload,n.payload_hash
    from jsonb_to_recordset(documentos) as n(
      id text, content_type public.content_type, slug text, nome text, payload jsonb, payload_hash text
    )
  on conflict (id) do update set nome=excluded.nome, payload=excluded.payload,
    payload_hash=excluded.payload_hash, version=excluded.version,
    source_pack_id=excluded.source_pack_id, source_pack_version=excluded.source_pack_version, status=excluded.status
    where content_documents.payload_hash = (
      select x->>'esperado' from jsonb_array_elements(documentos) x where x->>'id'=excluded.id
    );
  get diagnostics alterados = row_count;
  if alterados <> jsonb_array_length(documentos) then raise exception 'Conflito ao gravar documentos'; end if;
  if exists (
    select 1 from jsonb_to_recordset(documentos) n(id text,payload_hash text)
    left join public.content_documents d on d.id=n.id
    where d.payload_hash is distinct from n.payload_hash or d.source_pack_id is distinct from id_pacote
  ) then raise exception 'Conflito ao gravar documentos'; end if;

  insert into public.content_changelog (document_id,content_type,change_type,pack_id,pack_version,payload_before,payload_after)
  select n.id,n.content_type,case when a.id is null then 'created' else 'updated' end,id_pacote,'1.5',a.payload,n.payload
  from jsonb_to_recordset(documentos) n(id text,content_type public.content_type,payload jsonb,payload_hash text)
  left join jsonb_to_recordset(anterior) a(id text,payload jsonb,payload_hash text) on a.id=n.id
  where a.payload_hash is distinct from n.payload_hash;
end
$$;

create or replace function public.reverter_livro_ruptura(revisao_atual text) returns void
language plpgsql set search_path = public, pg_temp
as $$
declare
  rodada public.ruptura_livro_revisoes%rowtype;
  id_pacote constant text := 'notion-ruptura-v1-5';
begin
  perform pg_advisory_xact_lock(hashtext(id_pacote));
  if (select content_hash from public.content_packs where id=id_pacote for update) is distinct from revisao_atual then
    raise exception 'Só é possível reverter a revisão ativa';
  end if;
  select * into strict rodada from public.ruptura_livro_revisoes where revisao=revisao_atual;
  perform d.id from public.content_documents d join jsonb_to_recordset(rodada.documentos_depois) n(id text)
    on n.id=d.id order by d.id for update of d;
  if exists (
    select 1 from jsonb_to_recordset(rodada.documentos_depois) n(id text,payload_hash text)
    left join public.content_documents d on d.id=n.id
    where d.payload_hash is distinct from n.payload_hash or d.source_pack_id is distinct from id_pacote
      or d.status is distinct from 'published'
  ) then raise exception 'Há edições posteriores à revisão'; end if;

  update public.content_documents d set nome=a.nome,status=a.status,version=a.version,
    source_pack_id=a.source_pack_id,source_pack_version=a.source_pack_version,payload=a.payload,payload_hash=a.payload_hash
    from jsonb_populate_recordset(null::public.content_documents, rodada.documentos_antes) a where a.id=d.id;
  update public.content_documents d set status='archived'
    where d.id in (select n->>'id' from jsonb_array_elements(rodada.documentos_depois) n)
      and d.id not in (select a->>'id' from jsonb_array_elements(rodada.documentos_antes) a);
  update public.content_packs set
    status=coalesce(rodada.anterior->>'status','draft'),
    content_hash=rodada.anterior->>'content_hash',
    manifest=coalesce(nullif(rodada.anterior->'manifest','null'::jsonb),'{}'::jsonb) || '{"sincronizacaoPausada":true}'::jsonb,
    updated_at=now() where id=id_pacote;
end
$$;

revoke all on function public.ativar_livro_ruptura(text,text,jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.reverter_livro_ruptura(text) from public, anon, authenticated;
grant execute on function public.ativar_livro_ruptura(text,text,jsonb,jsonb) to service_role;
grant execute on function public.reverter_livro_ruptura(text) to service_role;

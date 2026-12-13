create or replace function public.ativar_livro_ruptura(
  esperada text, revisao text, manifesto jsonb, documentos jsonb
) returns void
language plpgsql set search_path = public, pg_temp
as $$
declare
  pacote public.content_packs%rowtype;
  anterior jsonb;
  alterados integer;
  inseridos integer;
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

  update public.content_documents d
    set nome=n.nome, payload=n.payload, payload_hash=n.payload_hash,
      version='1.5',source_pack_id=id_pacote,source_pack_version='1.5',status='published'
    from jsonb_to_recordset(documentos) as n(
      id text, nome text, payload jsonb, payload_hash text, esperado text
    )
    where d.id=n.id and d.payload_hash is not distinct from n.esperado;
  get diagnostics alterados = row_count;

  insert into public.content_documents
    (id,content_type,slug,nome,status,version,source_pack_id,source_pack_version,payload,payload_hash)
  select n.id,n.content_type,n.slug,n.nome,'published','1.5',id_pacote,'1.5',n.payload,n.payload_hash
    from jsonb_to_recordset(documentos) as n(
      id text, content_type public.content_type, slug text, nome text, payload jsonb, payload_hash text
    )
    where not exists (select 1 from public.content_documents d where d.id=n.id)
  on conflict (id) do nothing;
  get diagnostics inseridos = row_count;
  if alterados + inseridos <> jsonb_array_length(documentos) then raise exception 'Conflito ao gravar documentos'; end if;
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

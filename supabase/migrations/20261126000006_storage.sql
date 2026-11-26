-- =============================================================================
-- 0006 Private file storage for documents and e-mail files.
-- Files are never public. The app hands out short-lived signed links.
-- Path convention: <organization_id>/<document_id>/<file name>
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 26214400) -- 25 MB
on conflict (id) do nothing;

create policy documents_bucket_select on storage.objects for select to authenticated
  using (bucket_id = 'documents' and app.can_read());
create policy documents_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and app.can_write());
create policy documents_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and app.is_admin());

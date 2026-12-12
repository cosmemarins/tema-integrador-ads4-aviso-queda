-- Migração 01 (11/12/2026): novo tipo de evento "encerrado_no_dispositivo"
-- (alerta encerrado no próprio aparelho, sem o cuidador). Rode UMA vez no
-- Supabase > SQL Editor > New query > cole > Run. Só para bancos criados
-- antes desta data; o schema.sql já está atualizado.

alter table public.eventos drop constraint eventos_tipo_check;
alter table public.eventos add constraint eventos_tipo_check
  check (tipo in ('queda', 'panico', 'cancelado_pela_usuaria', 'encerrado_no_dispositivo'));

drop policy "esp32 insere eventos" on public.eventos;
create policy "esp32 insere eventos" on public.eventos for insert to anon
  with check (tipo in ('queda', 'panico', 'cancelado_pela_usuaria', 'encerrado_no_dispositivo'));

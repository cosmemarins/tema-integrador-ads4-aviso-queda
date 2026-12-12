-- Aviso de Queda (Trilha D): estrutura do banco no Supabase
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run.

-- ============ Tabelas ============

create table public.dispositivos (
  id text primary key,                         -- ex.: 'casa-1' (igual ao DISPOSITIVO_ID do firmware)
  apelido text not null,                       -- sem nome real, endereço ou CPF (LGPD)
  criado_em timestamptz not null default now(),
  ultimo_contato timestamptz
);

create table public.leituras (
  id bigint generated always as identity primary key,
  dispositivo_id text not null references public.dispositivos(id),
  aceleracao_g real not null,                  -- pico de aceleração nos últimos 5 s
  criado_em timestamptz not null default now()
);
create index leituras_dispositivo_data on public.leituras (dispositivo_id, criado_em desc);

create table public.eventos (
  id bigint generated always as identity primary key,
  dispositivo_id text not null references public.dispositivos(id),
  tipo text not null check (tipo in ('queda', 'panico', 'cancelado_pela_usuaria', 'encerrado_no_dispositivo')),
  criado_em timestamptz not null default now(),
  reconhecido_por uuid references auth.users(id),
  reconhecido_em timestamptz
);
create index eventos_dispositivo_data on public.eventos (dispositivo_id, criado_em desc);

create table public.comandos (
  id bigint generated always as identity primary key,
  dispositivo_id text not null references public.dispositivos(id),
  acao text not null check (acao in ('reconhecer', 'testar', 'silenciar')),
  criado_por uuid references auth.users(id) default auth.uid(),  -- quem acionou
  status text not null default 'pendente' check (status in ('pendente', 'executado')),
  criado_em timestamptz not null default now(),
  executado_em timestamptz
);

-- ============ Automatismos ============

-- Grava a hora em que o ESP32 executou o comando.
create function public.marcar_execucao() returns trigger
language plpgsql as $$
begin
  if new.status = 'executado' and old.status <> 'executado' then
    new.executado_em := now();
  end if;
  return new;
end $$;

create trigger comandos_execucao before update on public.comandos
for each row execute function public.marcar_execucao();

-- Atualiza "último contato" do dispositivo a cada leitura (para mostrar online/offline).
create function public.atualizar_contato() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.dispositivos set ultimo_contato = now() where id = new.dispositivo_id;
  return new;
end $$;

create trigger leituras_contato after insert on public.leituras
for each row execute function public.atualizar_contato();

-- ============ Permissões ============
-- anon = o ESP32 (chave pública). authenticated = cuidador logado no app.

alter table public.dispositivos enable row level security;
alter table public.leituras     enable row level security;
alter table public.eventos      enable row level security;
alter table public.comandos     enable row level security;

-- O ESP32 só pode: inserir leituras e eventos (só as colunas necessárias),
-- ler comandos pendentes e marcá-los como executados.
revoke all on public.dispositivos, public.leituras, public.eventos, public.comandos from anon;
grant insert (dispositivo_id, aceleracao_g) on public.leituras to anon;
grant insert (dispositivo_id, tipo) on public.eventos to anon;
grant select (id, acao, dispositivo_id, status, criado_em) on public.comandos to anon;
grant update (status) on public.comandos to anon;

create policy "esp32 insere leituras" on public.leituras for insert to anon with check (true);
create policy "esp32 insere eventos" on public.eventos for insert to anon
  with check (tipo in ('queda', 'panico', 'cancelado_pela_usuaria', 'encerrado_no_dispositivo'));
-- (o ESP32 filtra os pendentes na consulta; a leitura precisa valer também
--  para a linha já marcada como executada, senão o PostgreSQL recusa a atualização)
create policy "esp32 le comandos" on public.comandos for select to anon using (true);
create policy "esp32 marca comando executado" on public.comandos for update to anon
  using (status = 'pendente') with check (status = 'executado');

-- O cuidador logado vê tudo, cria comandos e reconhece eventos.
grant select on public.dispositivos, public.leituras, public.eventos, public.comandos to authenticated;
grant insert (dispositivo_id, acao) on public.comandos to authenticated;
grant update (reconhecido_por, reconhecido_em) on public.eventos to authenticated;

create policy "cuidador ve dispositivos" on public.dispositivos for select to authenticated using (true);
create policy "cuidador ve leituras" on public.leituras for select to authenticated using (true);
create policy "cuidador ve eventos" on public.eventos for select to authenticated using (true);
create policy "cuidador reconhece eventos" on public.eventos for update to authenticated
  using (true) with check (reconhecido_por = auth.uid());
create policy "cuidador ve comandos" on public.comandos for select to authenticated using (true);
create policy "cuidador cria comandos" on public.comandos for insert to authenticated
  with check (criado_por = auth.uid());

-- ============ Tempo real ============
alter publication supabase_realtime add table public.leituras, public.eventos, public.comandos;

-- ============ Dispositivo inicial ============
insert into public.dispositivos (id, apelido) values ('casa-1', 'Casa 1');

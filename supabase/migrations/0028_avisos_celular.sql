-- =====================================================================
--  Aviso "É a sua vez" no celular (Web Push)
--  Cada aparelho que ativa o aviso guarda aqui a inscrição dele.
--  O jogador vê e apaga só as dele; o mestre da mesa lê (para avisar) e
--  apaga as que o serviço de push disser que expiraram.
-- =====================================================================
create table if not exists public.avisos_inscricoes (
  id            uuid primary key default gen_random_uuid(),
  mesa_id       uuid not null references public.mesas on delete cascade,
  personagem_id uuid not null references public.personagens on delete cascade,
  user_id       uuid not null default auth.uid(),
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  criado_em     timestamptz not null default now()
);
create index if not exists avisos_inscricoes_p on public.avisos_inscricoes (personagem_id);

alter table public.avisos_inscricoes enable row level security;
create policy dono_inserir on public.avisos_inscricoes for insert
  with check (user_id = auth.uid() and eh_dono(personagem_id) and eh_membro(mesa_id));
create policy dono_atualizar on public.avisos_inscricoes for update
  using (user_id = auth.uid()) with check (user_id = auth.uid() and eh_dono(personagem_id));
create policy ler on public.avisos_inscricoes for select
  using (user_id = auth.uid() or eh_mestre(mesa_id));
create policy apagar on public.avisos_inscricoes for delete
  using (user_id = auth.uid() or eh_mestre(mesa_id));
grant select, insert, update, delete on public.avisos_inscricoes to authenticated;

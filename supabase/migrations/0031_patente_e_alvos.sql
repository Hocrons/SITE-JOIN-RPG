-- =====================================================================
--  PATENTE DA MESA + ALVO DE HABILIDADES
--  * mesas.patente: o mestre define a patente geral dos agentes; a ficha
--    usa o "limite de itens por categoria" dela (Livro, Tabela 3.1).
--    null = não controlar.
--  * personagem_itens.alvo_id: habilidades que valem para um item
--    escolhido (ex.: A Favorita, do Aniquilador, aponta para uma arma).
--  Pode rodar de novo.
-- =====================================================================

alter table public.mesas add column if not exists patente text;
alter table public.mesas drop constraint if exists mesas_patente_valida;
alter table public.mesas add constraint mesas_patente_valida
  check (patente is null or patente in ('recruta', 'operador', 'agente_especial', 'oficial', 'elite'));

alter table public.personagem_itens add column if not exists alvo_id uuid
  references public.personagem_itens (id) on delete set null;

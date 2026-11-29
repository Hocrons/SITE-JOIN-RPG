-- =====================================================================
--  Altura real das figuras: cada token (e item da biblioteca) pode ter a
--  altura do personagem em metros. Sem altura, a figura se ajusta como
--  antes. A cena tem uma escala geral das figuras.
-- =====================================================================
alter table public.tokens            add column if not exists altura_m real check (altura_m is null or altura_m between 0.2 and 20);
alter table public.biblioteca_tokens add column if not exists altura_m real check (altura_m is null or altura_m between 0.2 and 20);
alter table public.cenas             add column if not exists escala_figuras real not null default 1 check (escala_figuras between 0.3 and 3);

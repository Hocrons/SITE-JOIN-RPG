-- =====================================================================
--  Mapa 3D: endereço do servidor do mapa (no PC do mestre ou na nuvem).
--  O programa do mestre abre /mapa3d?servidor=<endereço> e o site do mestre
--  grava aqui. Só o mestre altera (política "mudar" de mesas); todos da mesa
--  leem e recebem a mudança ao vivo (mesas já está no tempo real).
-- =====================================================================
alter table public.mesas add column if not exists vtt_url text
  check (vtt_url is null or vtt_url ~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?$');
alter table public.mesas add column if not exists vtt_url_em timestamptz;

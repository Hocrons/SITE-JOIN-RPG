import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/**
 * Manda "É a sua vez" para os aparelhos de um personagem.
 * Usa o login de quem chamou (não a chave secreta do Supabase): o banco só entrega as
 * inscrições para o mestre da mesa, então só o mestre consegue disparar o aviso.
 */
export async function POST(req: Request) {
  const privada = process.env.VAPID_PRIVATE_KEY;
  if (!privada || !PUBLICA) return NextResponse.json({ erro: "Faltam as chaves VAPID na Vercel." }, { status: 501 });
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ erro: "Sem login." }, { status: 401 });
  const { mesaId, personagemId, rodada } = (await req.json().catch(() => ({}))) as { mesaId?: string; personagemId?: string; rodada?: number };
  if (!mesaId || !personagemId) return NextResponse.json({ erro: "Faltam dados." }, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const sb = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  // só o mestre da mesa pode avisar
  const { data: mestre } = await sb.rpc("eh_mestre", { m: mesaId });
  if (mestre !== true) return NextResponse.json({ erro: "Só o mestre avisa." }, { status: 403 });

  const { data: inscricoes, error } = await sb.from("avisos_inscricoes").select("id, endpoint, p256dh, auth").eq("mesa_id", mesaId).eq("personagem_id", personagemId);
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  if (!inscricoes?.length) return NextResponse.json({ enviados: 0 });

  webpush.setVapidDetails(process.env.VAPID_ASSUNTO ?? "mailto:mestre@paratus.app", PUBLICA, privada);
  const corpo = JSON.stringify({
    titulo: "É a sua vez!",
    corpo: rodada ? `Rodada ${rodada}. Abra a mesa para agir.` : "Abra a mesa para agir.",
    tag: "vez",
    url: "/ficha",
  });
  let enviados = 0;
  const expiradas: string[] = [];
  await Promise.all(
    inscricoes.map(async (i) => {
      try {
        await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, corpo, { TTL: 120, urgency: "high" });
        enviados++;
      } catch (e) {
        const s = (e as { statusCode?: number }).statusCode;
        if (s === 404 || s === 410) expiradas.push(i.id);
      }
    }),
  );
  if (expiradas.length) await sb.from("avisos_inscricoes").delete().in("id", expiradas);
  return NextResponse.json({ enviados });
}

"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

/** Chave pública do aviso (VAPID), em NEXT_PUBLIC_VAPID_PUBLIC_KEY. A privada fica só no servidor (VAPID_PRIVATE_KEY). */
export const CHAVE_PUBLICA_AVISO = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pedidoGuardado: EventoInstalar | null = null;
const ouvintes = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pedidoGuardado = e as EventoInstalar;
    ouvintes.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    pedidoGuardado = null;
    ouvintes.forEach((f) => f());
  });
}

export function registrarSW() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register("/sw.js").catch(() => null);
}

/** Estado do "app" neste aparelho: celular?, já instalado?, iPhone?, dá para instalar com um toque? */
export function useApp() {
  const [, forcar] = useState(0);
  const [info, setInfo] = useState({ celular: false, instalado: false, ios: false });
  useEffect(() => {
    const f = () => forcar((n) => n + 1);
    ouvintes.add(f);
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const celular = ios || /android|mobile/i.test(ua) || (window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 900);
    const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInfo({ celular, instalado, ios });
    registrarSW();
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  return {
    ...info,
    podeInstalarDireto: !!pedidoGuardado,
    async instalar() {
      if (!pedidoGuardado) return false;
      await pedidoGuardado.prompt();
      const r = await pedidoGuardado.userChoice;
      pedidoGuardado = null;
      forcar((n) => n + 1);
      return r.outcome === "accepted";
    },
  };
}

// ------------------------------------------------------------------ aviso "É a sua vez"
function base64ParaBytes(b64: string) {
  const p = "=".repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function avisosSuportados() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** O aviso está ligado neste aparelho? */
export async function avisoLigado() {
  if (!avisosSuportados()) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return !!sub && Notification.permission === "granted";
}

export async function ligarAvisos(mesaId: string, personagemId: string) {
  if (!CHAVE_PUBLICA_AVISO) throw new Error("O aviso ainda não foi configurado pelo mestre (falta a chave na Vercel).");
  if (!avisosSuportados()) throw new Error("Este navegador não recebe avisos. No iPhone, instale o app primeiro (Compartilhar → Adicionar à Tela de Início) e abra por ele.");
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") throw new Error("O aviso foi bloqueado. Libere as notificações do site nas configurações do celular.");
  const reg = (await registrarSW()) ?? (await navigator.serviceWorker.ready);
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(CHAVE_PUBLICA_AVISO) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const sb = supabase();
  await sb.from("avisos_inscricoes").delete().eq("endpoint", j.endpoint);
  const { error } = await sb
    .from("avisos_inscricoes")
    .insert({ mesa_id: mesaId, personagem_id: personagemId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
  if (error) throw new Error(error.message.includes("avisos_inscricoes") ? "Rode a migração 0028 no Supabase." : error.message);
}

export async function desligarAvisos() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase().from("avisos_inscricoes").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Mestre: manda "É a sua vez" para os celulares do jogador (sem esperar a resposta). */
export async function avisarVez(mesaId: string, personagemId: string, rodada: number) {
  try {
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/aviso-vez", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mesaId, personagemId, rodada }),
      keepalive: true,
    });
  } catch {
    /* aviso é extra: falhar não atrapalha o combate */
  }
}

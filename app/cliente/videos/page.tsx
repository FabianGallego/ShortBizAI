"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type VideoRecord = {
  id: number;
  titulo: string | null;
  estado: string | null;
  fecha: string | null;
  plataformas: string | null;
  urls: unknown;
};

function getFinalVideoUrl(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const urls = value as Record<string, unknown>;
  const candidates = [urls.final, urls.video, urls.url, urls.videoUrl];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^https?:\/\//i.test(candidate.trim())) {
      return candidate.trim();
    }
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const nested = candidate as Record<string, unknown>;
      for (const key of ["url", "videoUrl", "publicUrl"]) {
        const url = nested[key];
        if (typeof url === "string" && /^https?:\/\//i.test(url.trim())) return url.trim();
      }
    }
  }
  return null;
}

function formatDate(value: string | null): string {
  if (!value) return "Fecha no disponible";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

export default function ClienteVideosPage() {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [empresaNombre, setEmpresaNombre] = useState("tu negocio");
  const [refreshing, setRefreshing] = useState(false);

  const cargarVideos = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw new Error(userError.message);
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("perfiles")
        .select("rol, activo")
        .eq("user_id", user.id)
        .maybeSingle();
      if (profileError) throw new Error(`No se pudo validar tu perfil: ${profileError.message}`);
      if (!profile || !profile.activo || !["propietario", "usuario"].includes(profile.rol)) {
        window.location.href = "/login";
        return;
      }

      const { data: relation, error: relationError } = await supabase
        .from("usuarios_empresas")
        .select("empresa_id")
        .eq("user_id", user.id)
        .eq("activo", true)
        .maybeSingle();
      if (relationError) throw new Error(`No se pudo identificar tu negocio: ${relationError.message}`);
      if (!relation?.empresa_id) throw new Error("Tu usuario todavía no tiene un negocio asignado.");

      const { data: company, error: companyError } = await supabase
        .from("empresas")
        .select("nombre")
        .eq("id", relation.empresa_id)
        .maybeSingle();
      if (companyError) throw new Error(`No se pudo cargar el negocio: ${companyError.message}`);
      if (company?.nombre) setEmpresaNombre(company.nombre);

      const { data, error: videosError } = await supabase
        .from("videos")
        .select("id, titulo, estado, fecha, plataformas, urls")
        .eq("empresa_id", relation.empresa_id)
        .eq("estado", "completado")
        .order("fecha", { ascending: false });
      if (videosError) throw new Error(`No se pudieron cargar los videos: ${videosError.message}`);

      setVideos((data || []) as VideoRecord[]);
    } catch (err) {
      console.error("ERROR VIDEOTECA:", err);
      setError(err instanceof Error ? err.message : "No pudimos cargar tus videos.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void cargarVideos();
  }, [cargarVideos]);

  return (
    <main className="min-h-screen bg-[#160c07] px-4 py-8 text-[#f1e2d2] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col gap-5 border-b border-[#493121] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <a href="/dashboard" className="text-sm text-[#c49b6c] transition hover:text-[#e2c39c]">← Volver al panel</a>
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[#9b8067]">Biblioteca de contenido</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Mis videos</h1>
            <p className="mt-2 text-sm text-[#b39a84]">Comerciales terminados de {empresaNombre}.</p>
          </div>
          <button onClick={() => void cargarVideos(true)} disabled={refreshing || loading} className="inline-flex items-center justify-center rounded-xl border border-[#735235] bg-[#2b1a10] px-5 py-3 text-sm font-semibold text-[#e8d4bd] transition hover:bg-[#3a2417] disabled:cursor-not-allowed disabled:opacity-50">
            {refreshing ? "Actualizando…" : "Actualizar biblioteca"}
          </button>
        </header>

        {loading ? (
          <div className="rounded-2xl border border-[#493121] bg-[#24160e] p-10 text-center text-sm text-[#b39a84]">Cargando tus comerciales…</div>
        ) : error ? (
          <div className="rounded-2xl border border-red-900/60 bg-[#2a1711] p-6">
            <h2 className="text-lg font-semibold text-[#f1d7c9]">No pudimos cargar la videoteca</h2>
            <p className="mt-2 text-sm text-[#c9a99a]">{error}</p>
            <button onClick={() => void cargarVideos()} className="mt-5 rounded-xl bg-[#9a6d3f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#b07d49]">Intentar nuevamente</button>
          </div>
        ) : videos.length === 0 ? (
          <div className="rounded-2xl border border-[#493121] bg-[#24160e] px-6 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#735235] bg-[#302015] text-[#d8b07d]">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>
            </div>
            <h2 className="mt-5 text-xl font-semibold">Todavía no hay comerciales guardados</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#a98e75]">Cuando se produzca y guarde un comercial para este negocio, aparecerá aquí para reproducirlo y descargarlo.</p>
          </div>
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between">
              <p className="text-sm text-[#b39a84]">{videos.length} {videos.length === 1 ? "comercial guardado" : "comerciales guardados"}</p>
            </div>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {videos.map((video) => {
                const url = getFinalVideoUrl(video.urls);
                return (
                  <article key={video.id} className="overflow-hidden rounded-2xl border border-[#493121] bg-[#24160e] shadow-[0_16px_40px_rgba(0,0,0,0.2)]">
                    <div className="aspect-video bg-black">
                      {url ? <video src={url} controls preload="metadata" playsInline className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center px-5 text-center text-sm text-[#a98e75]">No encontramos la dirección del archivo de video.</div>}
                    </div>
                    <div className="p-5">
                      <h2 className="line-clamp-2 text-base font-semibold text-[#f1e2d2]">{video.titulo || "Comercial ShortBizAI"}</h2>
                      <p className="mt-2 text-xs text-[#9b8067]">{formatDate(video.fecha)}</p>
                      {video.plataformas && <p className="mt-2 text-xs text-[#b39a84]">Plataforma: {video.plataformas}</p>}
                      {url && <div className="mt-5 flex flex-wrap gap-3"><a href={url} target="_blank" rel="noreferrer" className="rounded-lg border border-[#735235] px-4 py-2 text-xs font-semibold text-[#e2c39c] transition hover:bg-[#3a2417]">Abrir video</a><a href={url} download className="rounded-lg bg-[#9a6d3f] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#b07d49]">Descargar</a></div>}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type VideoRegistro = {
  id: number;
  empresa_id: number;
  titulo: string | null;
  estado: string | null;
  fecha: string | null;
  plataformas: string | null;
  urls: unknown;
};

function urlFinal(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const data = value as Record<string, unknown>;
    const candidate = data.final ?? data.url ?? data.video ?? data.videoUrl;
    return typeof candidate === "string" ? candidate : "";
  }
  return "";
}

function fechaLegible(value: string | null): string {
  if (!value) return "Fecha no disponible";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("es-CO", { year: "numeric", month: "long", day: "numeric" });
}

export default function VideosPage() {
  const [videos, setVideos] = useState<VideoRegistro[]>([]);
  const [empresaNombre, setEmpresaNombre] = useState("Mi negocio");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void cargarVideos();
  }, []);

  async function cargarVideos() {
    try {
      setCargando(true);
      setError("");

      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw new Error(authError.message);
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: relacion, error: relacionError } = await supabase
        .from("usuarios_empresas")
        .select("empresa_id, activo")
        .eq("user_id", user.id)
        .eq("activo", true)
        .maybeSingle();

      if (relacionError) throw new Error(`No se pudo identificar el negocio: ${relacionError.message}`);
      if (!relacion?.empresa_id) throw new Error("Este usuario no tiene un negocio activo asignado.");

      const { data: empresa, error: empresaError } = await supabase
        .from("empresas")
        .select("nombre")
        .eq("id", relacion.empresa_id)
        .maybeSingle();
      if (empresaError) throw new Error(`No se pudo cargar el negocio: ${empresaError.message}`);
      if (empresa?.nombre) setEmpresaNombre(empresa.nombre);

      const { data, error: videosError } = await supabase
        .from("videos")
        .select("id, empresa_id, titulo, estado, fecha, plataformas, urls")
        .eq("empresa_id", relacion.empresa_id)
        .eq("estado", "completado")
        .order("fecha", { ascending: false });

      if (videosError) throw new Error(`No se pudieron cargar los videos: ${videosError.message}`);
      setVideos((data || []) as VideoRegistro[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error al cargar la videoteca.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#eadfd2] text-[#2b1b11]">
      <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 xl:px-10">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <a href="/dashboard" className="text-sm font-medium text-[#896c52] hover:text-[#493225]">← Volver al panel</a>
            <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#967b63]">Biblioteca audiovisual · {empresaNombre}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#352317] sm:text-4xl">Mis videos</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#806751]">Aquí encontrarás los comerciales terminados de tu negocio. Puedes reproducirlos y descargarlos.</p>
          </div>
          <button onClick={() => void cargarVideos()} className="rounded-xl border border-[#cbb8a4] bg-[#f7f1ea] px-4 py-2.5 text-sm font-semibold text-[#63472f] transition hover:bg-white">Actualizar biblioteca</button>
        </header>

        {cargando ? (
          <div className="rounded-2xl border border-[#d6c5b4] bg-[#f6efe7] p-10 text-center text-sm text-[#806751]">Cargando tus videos...</div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">{error}</div>
        ) : videos.length === 0 ? (
          <section className="rounded-[28px] border border-[#d6c5b4] bg-[#f6efe7] px-6 py-16 text-center shadow-[0_8px_30px_rgba(77,47,26,0.05)]">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eadfd2] text-3xl">▶</div>
            <h2 className="mt-5 text-xl font-semibold text-[#493225]">Tu videoteca está lista</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#8b735d]">Cuando el equipo de producción termine un comercial para tu negocio, aparecerá aquí automáticamente.</p>
          </section>
        ) : (
          <>
            <div className="mb-5 flex items-center justify-between">
              <p className="text-sm font-semibold text-[#624832]">{videos.length} {videos.length === 1 ? "video terminado" : "videos terminados"}</p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {videos.map((video) => {
                const url = urlFinal(video.urls);
                return (
                  <article key={video.id} className="overflow-hidden rounded-2xl border border-[#d6c5b4] bg-[#f8f2eb] shadow-[0_8px_30px_rgba(77,47,26,0.07)]">
                    <div className="aspect-video bg-[#1d1009]">
                      {url ? <video src={url} controls preload="metadata" playsInline className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center px-5 text-center text-sm text-[#d9c5ad]">El registro no contiene una dirección de video válida.</div>}
                    </div>
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-semibold leading-snug text-[#493225]">{video.titulo || "Comercial ShortBizAI"}</h2>
                        <span className="shrink-0 rounded-full bg-[#e7eddf] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#536844]">Terminado</span>
                      </div>
                      <p className="mt-2 text-xs text-[#8b735d]">Creado: {fechaLegible(video.fecha)}</p>
                      {video.plataformas && <p className="mt-1 text-xs text-[#8b735d]">Plataforma: {video.plataformas}</p>}
                      {url && <a href={url} download target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#382416] px-4 py-2.5 text-xs font-semibold text-[#f5e8d8] transition hover:bg-[#563820]">Descargar video ↓</a>}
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

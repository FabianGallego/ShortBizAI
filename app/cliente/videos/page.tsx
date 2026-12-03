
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

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const urls = value as Record<string, unknown>;

  for (const candidate of [
    urls.final,
    urls.video,
    urls.url,
    urls.videoUrl,
  ]) {
    if (
      typeof candidate === "string" &&
      /^https?:\/\//i.test(candidate.trim())
    ) {
      return candidate.trim();
    }

    if (
      candidate &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      const nested = candidate as Record<string, unknown>;

      for (const key of ["url", "videoUrl", "publicUrl"]) {
        const url = nested[key];

        if (
          typeof url === "string" &&
          /^https?:\/\//i.test(url.trim())
        ) {
          return url.trim();
        }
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
  const [videoSeleccionado, setVideoSeleccionado] =
    useState<VideoRecord | null>(null);

  const cargarVideos = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        window.location.href = "/login";
        return;
      }

      const response = await fetch("/api/videos", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error || "No pudimos cargar tus videos."
        );
      }

      setVideos((result.videos || []) as VideoRecord[]);

      if (result.empresaNombre) {
        setEmpresaNombre(result.empresaNombre);
      }
    } catch (err) {
      console.error("ERROR VIDEOTECA:", err);

      setError(
        err instanceof Error
          ? err.message
          : "No pudimos cargar tus videos."
      );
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
            <a
              href="/dashboard"
              className="text-sm text-[#c49b6c] transition hover:text-[#e2c39c]"
            >
              ← Volver al panel
            </a>

            <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-[#9b8067]">
              Videoteca del negocio
            </p>

            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Mis videos
            </h1>

            <p className="mt-2 text-sm text-[#b39a84]">
              Comerciales terminados de {empresaNombre}.
            </p>
          </div>

          <button
            onClick={() => void cargarVideos(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center rounded-xl border border-[#735235] bg-[#2b1a10] px-5 py-3 text-sm font-semibold text-[#e8d4bd] transition hover:bg-[#3a2417] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {refreshing
              ? "Actualizando…"
              : "Actualizar videoteca"}
          </button>
        </header>

        {loading ? (
          <div className="rounded-2xl border border-[#493121] bg-[#24160e] p-10 text-center text-sm text-[#b39a84]">
            Cargando tus comerciales…
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-900/60 bg-[#2a1711] p-6">
            <h2 className="text-lg font-semibold text-[#f1d7c9]">
              No pudimos cargar la videoteca
            </h2>

            <p className="mt-2 text-sm text-[#c9a99a]">
              {error}
            </p>

            <button
              onClick={() => void cargarVideos()}
              className="mt-5 rounded-xl bg-[#9a6d3f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#b07d49]"
            >
              Intentar nuevamente
            </button>
          </div>
        ) : videos.length === 0 ? (
          <div className="rounded-2xl border border-[#493121] bg-[#24160e] px-6 py-16 text-center">
            <h2 className="text-xl font-semibold">
              Todavía no hay comerciales guardados
            </h2>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#a98e75]">
              Cuando se produzca o se suba un comercial para este
              negocio, aparecerá aquí para reproducirlo y descargarlo.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-5 text-sm text-[#b39a84]">
              {videos.length}{" "}
              {videos.length === 1
                ? "comercial guardado"
                : "comerciales guardados"}
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {videos.map((video) => {
                const url = getFinalVideoUrl(video.urls);

                return (
                  <article
                    key={video.id}
                    className="overflow-hidden rounded-xl border border-[#493121] bg-[#24160e] shadow-[0_12px_30px_rgba(0,0,0,0.18)]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        url && setVideoSeleccionado(video)
                      }
                      disabled={!url}
                      aria-label={`Reproducir ${
                        video.titulo || "comercial ShortBizAI"
                      }`}
                      className="group relative block w-full overflow-hidden bg-black text-left disabled:cursor-not-allowed"
                    >
                      <div className="aspect-[9/16] w-full">
                        {url ? (
                          <video
                            src={url}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full bg-black object-contain"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center px-3 text-center text-xs text-[#a98e75]">
                            Video no disponible
                          </div>
                        )}
                      </div>

                      {url && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/15 transition group-hover:bg-black/35">
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-2xl text-white">
                            ▶
                          </span>
                        </span>
                      )}
                    </button>

                    <div className="p-3">
                      <h2 className="line-clamp-2 text-sm font-semibold text-[#f1e2d2]">
                        {video.titulo || "Comercial ShortBizAI"}
                      </h2>

                      <p className="mt-1 text-[11px] text-[#9b8067]">
                        {formatDate(video.fecha)}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      {videoSeleccionado &&
        getFinalVideoUrl(videoSeleccionado.urls) && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reproductor de video"
            onClick={() => setVideoSeleccionado(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          >
            <button
              type="button"
              onClick={() => setVideoSeleccionado(null)}
              aria-label="Cerrar reproductor"
              className="absolute right-5 top-4 z-10 rounded-full bg-white/15 px-4 py-2 text-2xl text-white"
            >
              ×
            </button>

            <div
              onClick={(event) => event.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-5xl flex-col items-center gap-3"
            >
              <h2 className="text-center text-lg font-semibold text-white">
                {videoSeleccionado.titulo ||
                  "Comercial ShortBizAI"}
              </h2>

              <video
                src={
                  getFinalVideoUrl(videoSeleccionado.urls) ||
                  undefined
                }
                controls
                autoPlay
                playsInline
                className="max-h-[78vh] max-w-full rounded-xl bg-black object-contain"
              />

              <p className="text-xs text-white/60">
                El video se muestra en su proporción original.
              </p>
            </div>
          </div>
        )}
    </main>
  );
}

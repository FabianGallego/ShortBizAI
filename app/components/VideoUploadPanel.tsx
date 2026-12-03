"use client";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  empresaId: number;
  onUploaded?: () => void;
};

export default function VideoUploadPanel({ empresaId, onUploaded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [titulo, setTitulo] = useState("");
  const [plataformas, setPlataformas] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function upload() {
    if (!file || busy) return;

    setBusy(true);
    setMessage("");
    setError(false);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("Tu sesión expiró. Vuelve a iniciar sesión.");
      }

      const body = new FormData();
      body.append("file", file);
      body.append(
        "titulo",
        titulo.trim() || file.name.replace(/\.[^.]+$/, "")
      );
      body.append("plataformas", plataformas);
      body.append("empresaId", String(empresaId));

      const response = await fetch("/api/videos", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        body,
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || "No se pudo subir el video.");
      }

      setMessage("Video guardado en la videoteca del negocio.");
      setFile(null);
      setTitulo("");
      setPlataformas("");

      if (inputRef.current) {
        inputRef.current.value = "";
      }

      onUploaded?.();
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error
          ? err.message
          : "No se pudo subir el video."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      style={{
        border: "1px solid #d4d4d8",
        borderRadius: 14,
        padding: 18,
        background: "#fff",
      }}
    >
      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
        Subir video terminado
      </h3>

      <p
        style={{
          margin: "6px 0 14px",
          color: "#64748b",
          fontSize: 13,
        }}
      >
        El archivo se guardará en la videoteca privada de esta empresa. Máximo
        50 MB; MP4, WebM o MOV.
      </p>

      <div style={{ display: "grid", gap: 10 }}>
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          onChange={(event) => setFile(event.target.files?.[0] || null)}
        />

        <input
          value={titulo}
          onChange={(event) => setTitulo(event.target.value)}
          placeholder="Título del comercial (opcional)"
          style={{
            border: "1px solid #d4d4d8",
            borderRadius: 8,
            padding: 10,
          }}
        />

        <input
          value={plataformas}
          onChange={(event) => setPlataformas(event.target.value)}
          placeholder="Plataformas (opcional)"
          style={{
            border: "1px solid #d4d4d8",
            borderRadius: 8,
            padding: 10,
          }}
        />

        <button
          type="button"
          onClick={upload}
          disabled={!file || busy}
          style={{
            justifySelf: "start",
            border: 0,
            borderRadius: 9,
            padding: "10px 16px",
            background: !file || busy ? "#a1a1aa" : "#111827",
            color: "white",
            fontWeight: 700,
            cursor: !file || busy ? "not-allowed" : "pointer",
          }}
        >
          {busy ? "Subiendo…" : "Subir a la videoteca"}
        </button>

        {message && (
          <p
            role="status"
            style={{
              margin: 0,
              color: error ? "#b91c1c" : "#166534",
              fontSize: 13,
            }}
          >
            {message}
          </p>
        )}
      </div>
    </section>
  );
}

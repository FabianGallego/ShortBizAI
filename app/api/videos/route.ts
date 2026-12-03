import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "videos-shortbizai";
const MAX_FILE_BYTES = 50 * 1024 * 1024; // límite predeterminado del bucket en Supabase
const ALLOWED_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);

type Actor = { userId: string; role: "super_admin" | "propietario"; empresaId: number };
type ApiResult = { admin?: SupabaseClient; actor?: Actor; response?: NextResponse };

function jsonError(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

async function getAuthorizedActor(request: Request, requestedEmpresaId?: number): Promise<ApiResult> {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { response: jsonError("Debes iniciar sesión.", 401) };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    console.error("Falta configuración de Supabase para la videoteca.");
    return { response: jsonError("El servidor no tiene configurado el acceso a la videoteca.", 500) };
  }

  const auth = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  if (authError || !authData.user) return { response: jsonError("La sesión no es válida.", 401) };

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: profile, error: profileError } = await admin
    .from("perfiles").select("rol, activo").eq("user_id", authData.user.id).maybeSingle();
  if (profileError) {
    console.error("Error consultando perfil de videoteca:", profileError);
    return { response: jsonError("No fue posible validar tu perfil.", 500) };
  }
  if (!profile || profile.activo !== true) return { response: jsonError("Tu cuenta no está activa.", 403) };

  let empresaId: number;
  let role: Actor["role"];
  if (profile.rol === "super_admin") {
    role = "super_admin";
    empresaId = Number(requestedEmpresaId);
    if (!Number.isSafeInteger(empresaId) || empresaId <= 0) {
      return { response: jsonError("Selecciona una empresa válida.", 400) };
    }
  } else if (profile.rol === "propietario") {
    role = "propietario";
    const { data: relation, error: relationError } = await admin
      .from("usuarios_empresas")
      .select("empresa_id")
      .eq("user_id", authData.user.id)
      .eq("rol", "propietario")
      .eq("activo", true)
      .maybeSingle();
    if (relationError) {
      console.error("Error consultando vínculo del propietario:", relationError);
      return { response: jsonError("No fue posible validar tu negocio.", 500) };
    }
    if (!relation?.empresa_id) return { response: jsonError("No tienes una empresa activa vinculada como propietario.", 403) };
    empresaId = Number(relation.empresa_id);
    if (requestedEmpresaId && requestedEmpresaId !== empresaId) {
      return { response: jsonError("No puedes acceder a la videoteca de otra empresa.", 403) };
    }
  } else {
    return { response: jsonError("No tienes permisos para acceder a la videoteca.", 403) };
  }

  const { data: company, error: companyError } = await admin
    .from("empresas").select("id, activo").eq("id", empresaId).maybeSingle();
  if (companyError) {
    console.error("Error consultando empresa de videoteca:", companyError);
    return { response: jsonError("No fue posible validar la empresa.", 500) };
  }
  if (!company || company.activo !== true) return { response: jsonError("La empresa no existe o está inactiva.", 403) };

  // Regla obligatoria: incluso el superadministrador solo puede operar si hay
  // al menos un propietario con perfil y relación activos para esta empresa.
  const { data: owners, error: ownersError } = await admin
    .from("usuarios_empresas")
    .select("user_id")
    .eq("empresa_id", empresaId)
    .eq("rol", "propietario")
    .eq("activo", true);
  if (ownersError) {
    console.error("Error consultando propietarios activos:", ownersError);
    return { response: jsonError("No fue posible validar el propietario de la empresa.", 500) };
  }
  const ownerIds = (owners || []).map((owner) => owner.user_id).filter(Boolean);
  if (!ownerIds.length) return { response: jsonError("La empresa no tiene un propietario activo vinculado.", 403) };

  const { data: activeOwners, error: activeOwnersError } = await admin
    .from("perfiles")
    .select("user_id")
    .in("user_id", ownerIds)
    .eq("rol", "propietario")
    .eq("activo", true);
  if (activeOwnersError) {
    console.error("Error validando perfiles propietarios:", activeOwnersError);
    return { response: jsonError("No fue posible validar la cuenta del propietario.", 500) };
  }
  if (!activeOwners?.length) return { response: jsonError("La empresa no tiene una cuenta de propietario activa.", 403) };

  return { admin, actor: { userId: authData.user.id, role, empresaId } };
}

function parseUrls(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : { final: value };
    } catch {
      return { final: value };
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export async function GET(request: Request) {
  try {
    const requested = new URL(request.url).searchParams.get("empresaId");
    const result = await getAuthorizedActor(request, requested ? Number(requested) : undefined);
    if (result.response) return result.response;
    const { admin, actor } = result;

    const { data, error } = await admin!
      .from("videos")
      .select("id, empresa_id, titulo, estado, fecha, plataformas, urls")
      .eq("empresa_id", actor!.empresaId)
      .eq("estado", "completado")
      .order("fecha", { ascending: false });
    if (error) {
      console.error("Error cargando videoteca:", error);
      return jsonError("No se pudieron cargar los videos.", 500);
    }

    const videos = await Promise.all((data || []).map(async (video) => {
      const urls = parseUrls(video.urls);
      const storagePath = typeof urls.storagePath === "string" ? urls.storagePath : null;
      if (storagePath && urls.bucket === BUCKET) {
        const { data: signed, error: signedError } = await admin!.storage
          .from(BUCKET).createSignedUrl(storagePath, 60 * 60);
        if (signedError) {
          console.error("No se pudo firmar el video:", signedError);
          return { ...video, urls: { ...urls, final: null } };
        }
        return { ...video, urls: { ...urls, final: signed.signedUrl } };
      }
      return { ...video, urls };
    }));

    const { data: company } = await admin!.from("empresas").select("nombre").eq("id", actor!.empresaId).maybeSingle();
    return NextResponse.json({ success: true, empresaId: actor!.empresaId, empresaNombre: company?.nombre || null, videos });
  } catch (error) {
    console.error("Error inesperado en GET /api/videos:", error);
    return jsonError("Ocurrió un error cargando la videoteca.", 500);
  }
}

export async function POST(request: Request) {
  let uploadedPath: string | null = null;
  let admin: SupabaseClient | undefined;
  try {
    const form = await request.formData();
    const requested = Number(form.get("empresaId") || 0);
    const result = await getAuthorizedActor(request, requested || undefined);
    if (result.response) return result.response;
    admin = result.admin;
    const empresaId = result.actor!.empresaId;

    const file = form.get("file");
    if (!(file instanceof File)) return jsonError("Selecciona un archivo de video.", 400);
    if (!ALLOWED_TYPES.has(file.type)) return jsonError("Formato no permitido. Usa MP4, WebM o MOV.", 415);
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return jsonError("El video debe pesar más de 0 bytes y máximo 50 MB.", 413);
    }

    const rawName = file.name.replace(/\\/g, "/").split("/").pop() || "video.mp4";
    const safeName = rawName.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-100) || "video.mp4";
    uploadedPath = `${empresaId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await admin!.storage.from(BUCKET).upload(uploadedPath, Buffer.from(await file.arrayBuffer()), {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) {
      console.error("Error subiendo video a Storage:", uploadError);
      return jsonError("No se pudo guardar el archivo en Storage.", 500);
    }

    const title = String(form.get("titulo") || rawName.replace(/\.[^.]+$/, "")).trim().slice(0, 180) || "Video del negocio";
    const plataformas = String(form.get("plataformas") || "").trim().slice(0, 180);
    const { data: row, error: insertError } = await admin!.from("videos").insert({
      empresa_id: empresaId,
      titulo: title,
      estado: "completado",
      fecha: new Date().toISOString().slice(0, 10),
      plataformas,
      urls: { bucket: BUCKET, storagePath: uploadedPath, source: "upload" },
    }).select("id, empresa_id, titulo, estado, fecha, plataformas, urls").single();

    if (insertError) {
      console.error("Error creando registro de videoteca:", insertError);
      await admin!.storage.from(BUCKET).remove([uploadedPath]);
      uploadedPath = null;
      return jsonError("El archivo se subió, pero no se pudo registrar en la videoteca.", 500);
    }

    const { data: signed } = await admin!.storage.from(BUCKET).createSignedUrl(uploadedPath, 60 * 60);
    return NextResponse.json({
      success: true,
      video: { ...row, urls: { bucket: BUCKET, storagePath: uploadedPath, final: signed?.signedUrl || null } },
    }, { status: 201 });
  } catch (error) {
    console.error("Error inesperado en POST /api/videos:", error);
    if (uploadedPath && admin) await admin.storage.from(BUCKET).remove([uploadedPath]).catch(() => undefined);
    return jsonError("Ocurrió un error al subir el video.", 500);
  }
}

// Firma electrónica del acuerdo de licencia de uso del software.
//
// Dos enlaces, uno por parte: el del titular (desarrollador) y el de la
// empresa. Firma primero el titular; en ese momento el texto queda congelado
// y es exactamente ese el que después ve y firma la empresa.
//
// Acciones (todas públicas; la llave es el token del enlace):
//   abrir    el texto del acuerdo, su huella y quién ha firmado
//   firmar   guarda nombre, cédula, firma dibujada y huella técnica,
//            y avisa por correo
//
// No usa tablas: todo queda en el bucket privado «acuerdos», al que solo
// entra la llave de servicio. Así no hace falta ninguna migración y la
// evidencia no se mezcla con los datos de la operación.
//
// Secretos: ver supabase/acuerdo.env.ejemplo. Usa además SMTP_USUARIO y
// SMTP_CLAVE, los mismos de firma-recibido.
//
// Desplegar con:  supabase functions deploy firma-acuerdo

import { createClient } from "jsr:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import {
  type Acuerdo, armarAcuerdo, DECLARACION_FIRMA, faltantesDe, textoPlano, VERSION_ACUERDO,
} from "./acuerdo.ts";

const BUCKET = "acuerdos";
const CARPETA = VERSION_ACUERDO;
const MAX_FIRMA_CARACTERES = 400_000;
const DIAS_LIMITE_FIRMA = 30;

type Rol = "titular" | "empresa";
const ROTULO: Record<Rol, string> = { titular: "EL TITULAR", empresa: "LA EMPRESA" };

const env = (nombre: string, porDefecto = "") => String(Deno.env.get(nombre) ?? porDefecto).trim();

// ── Utilidades ───────────────────────────────────────────────────────────────

const ORIGENES = env("ORIGENES_PERMITIDOS", "https://ingeanclajes.pages.dev,http://localhost:5173,http://127.0.0.1:5173")
  .split(",").map((x) => x.trim()).filter(Boolean);
const SUBDOMINIO_PAGES = /^https:\/\/[a-z0-9-]+\.ingeanclajes\.pages\.dev$/i;
const esOrigenPermitido = (origen: string) => ORIGENES.includes(origen) || SUBDOMINIO_PAGES.test(origen);

const CORS = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
const error = (mensaje: string, status = 400) => responder({ error: mensaje }, status);

const linea = (v: unknown, max: number) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const soloDigitos = (v: unknown) => String(v ?? "").replace(/\D+/g, "");
const correoValido = (v: string) => /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(v);

function escapeHtml(v: string) {
  return String(v ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

async function sha256Hex(datos: string) {
  const huella = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(datos));
  return Array.from(new Uint8Array(huella), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Comparación que no delata por el tiempo cuántas letras coinciden.
function iguales(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function ipDe(req: Request) {
  return linea(
    req.headers.get("cf-connecting-ip") ||
      (req.headers.get("x-forwarded-for") ?? "").split(",")[0] ||
      req.headers.get("x-real-ip") || "",
    64,
  ) || null;
}

const fechaCo = (iso: string) =>
  new Date(iso).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" });

function bytesDeDataUri(dataUri: string) {
  const b64 = dataUri.slice(dataUri.indexOf(",") + 1);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function base64De(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ── Datos del acuerdo ────────────────────────────────────────────────────────

function datosDesdeSecretos() {
  return {
    titularNombre: env("ACUERDO_TITULAR_NOMBRE"),
    titularCedula: env("ACUERDO_TITULAR_CEDULA"),
    titularDomicilio: env("ACUERDO_TITULAR_DOMICILIO"),
    titularCorreo: env("ACUERDO_CORREO_AVISO", "cristiandel48@gmail.com"),
    empresaRazonSocial: env("ACUERDO_EMPRESA_RAZON_SOCIAL"),
    empresaNit: env("ACUERDO_EMPRESA_NIT"),
    empresaDomicilio: env("ACUERDO_EMPRESA_DOMICILIO"),
    representanteNombre: env("ACUERDO_REPRESENTANTE_NOMBRE"),
    representanteCedula: env("ACUERDO_REPRESENTANTE_CEDULA"),
    fechaInicioUso: env("ACUERDO_FECHA_INICIO_USO"),
  };
}

// La cédula que debe escribir cada firmante: la que figura en el acuerdo.
const cedulaEsperada = (rol: Rol) =>
  soloDigitos(env(rol === "titular" ? "ACUERDO_TITULAR_CEDULA" : "ACUERDO_REPRESENTANTE_CEDULA"));

// ── Correo ───────────────────────────────────────────────────────────────────

type Adjunto = { filename: string; contentType: string; content: string; encoding: "base64" };

async function enviarCorreo({ para, asunto, texto, html, adjuntos = [] }: {
  para: string; asunto: string; texto: string; html: string; adjuntos?: Adjunto[];
}) {
  const usuario = Deno.env.get("SMTP_USUARIO");
  const password = Deno.env.get("SMTP_CLAVE");
  if (!usuario || !password) return { enviado: false, motivo: "Faltan los secretos SMTP_USUARIO y SMTP_CLAVE." };

  const intentar = async (conAdjuntos: boolean) => {
    const cliente = new SMTPClient({
      connection: {
        hostname: Deno.env.get("SMTP_SERVIDOR") ?? "smtp.gmail.com",
        port: Number(Deno.env.get("SMTP_PUERTO") ?? 465),
        tls: true,
        auth: { username: usuario, password },
      },
    });
    try {
      await cliente.send({
        // Sin nombre de la empresa en el remitente: este correo no es de ella.
        from: `Firma de acuerdo <${usuario}>`,
        to: para,
        subject: asunto, // sin tildes y corto: ver asuntoSeguro en firma-recibido
        content: texto,
        html,
        ...(conAdjuntos && adjuntos.length ? { attachments: adjuntos } : {}),
      });
    } finally {
      try { await cliente.close(); } catch { /* ya estaba cerrada */ }
    }
  };

  try {
    await intentar(true);
    return { enviado: true, adjuntos: adjuntos.length };
  } catch (fallo) {
    if (!adjuntos.length) return { enviado: false, motivo: String((fallo as Error)?.message ?? fallo) };
    // Si lo que falló fueron los adjuntos, que al menos llegue el aviso: las
    // imágenes quedan guardadas en el almacenamiento de todas formas.
    try {
      await intentar(false);
      return { enviado: true, adjuntos: 0, motivo: String((fallo as Error)?.message ?? fallo) };
    } catch (otro) {
      return { enviado: false, motivo: String((otro as Error)?.message ?? otro) };
    }
  }
}

function htmlAcuerdo(acuerdo: Acuerdo) {
  return `<h2 style="font-size:15px;line-height:1.4;margin:22px 0 10px">${escapeHtml(acuerdo.titulo)}</h2>`
    + acuerdo.secciones.map((s) =>
      `<h3 style="font-size:13px;margin:18px 0 6px">${escapeHtml(s.titulo)}</h3>`
      + s.parrafos.map((p) => `<p style="margin:0 0 9px;text-align:justify">${escapeHtml(p)}</p>`).join("")
    ).join("");
}

function marco(cuerpo: string) {
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:18px 12px;background:#f1f3f4">'
    + '<div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:10px;padding:24px 22px;font-family:Arial,Helvetica,sans-serif;color:#1d1d1f;font-size:13.5px;line-height:1.6">'
    + cuerpo + "</div></body></html>";
}

// ── Servidor ─────────────────────────────────────────────────────────────────

type Registro = {
  rol: Rol; nombre: string; documento: string; correo: string | null; firmadoEn: string;
  ip: string | null; agente: string | null; sha256: string; version: string;
  declaracionFirma: string;
};

Deno.serve(async (req) => {
  const origen = req.headers.get("origin") ?? "";
  const respuesta = await manejar(req);
  const cabeceras = new Headers(respuesta.headers);
  cabeceras.set("Access-Control-Allow-Origin", esOrigenPermitido(origen) ? origen : ORIGENES[0]);
  cabeceras.set("Vary", "Origin");
  return new Response(respuesta.body, { status: respuesta.status, headers: cabeceras });
});

async function manejar(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return error("Método no permitido.", 405);

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return error("El cuerpo de la petición no es JSON válido.");
  }

  try {
    // «pendiente»: la aplicación pregunta, con la sesión de quien acaba de
    // entrar, si esa persona tiene el acuerdo por firmar. Solo le contesta
    // que sí a la representante legal (su correo está en los secretos), y
    // solo a ella le entrega su enlace. Es un recordatorio: no impide entrar.
    if (String(cuerpo.accion ?? "") === "pendiente") {
      const correoRep = env("ACUERDO_REPRESENTANTE_CORREO").toLowerCase();
      if (!correoRep) return responder({ ok: true, pendiente: false });
      const comoUsuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      });
      const { data: sesion } = await comoUsuario.auth.getUser();
      if (String(sesion?.user?.email ?? "").toLowerCase() !== correoRep) return responder({ ok: true, pendiente: false });
      const servicio = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
        auth: { persistSession: false },
      });
      const hay = async (nombre: string) =>
        Boolean((await servicio.storage.from(BUCKET).download(`${CARPETA}/${nombre}`)).data);
      const pendiente = (await hay("titular.json")) && !(await hay("empresa.json"));
      if (!pendiente) return responder({ ok: true, pendiente: false });
      // Fecha límite para firmar: 30 días desde la firma del titular.
      let limite: string | null = null;
      try {
        const { data } = await servicio.storage.from(BUCKET).download(`${CARPETA}/titular.json`);
        const firmadoEn = JSON.parse(await data!.text()).firmadoEn;
        limite = new Date(new Date(firmadoEn).getTime() + DIAS_LIMITE_FIRMA * 86_400_000).toISOString();
      } catch { /* sin fecha: el aviso sale igual, sin límite */ }
      return responder({ ok: true, pendiente: true, token: env("ACUERDO_TOKEN_EMPRESA"), limite });
    }

    const token = linea(cuerpo.token, 64);
    const rol: Rol | null = !/^[a-f0-9]{32}$/.test(token) ? null
      : iguales(token, env("ACUERDO_TOKEN_EMPRESA")) ? "empresa"
      : iguales(token, env("ACUERDO_TOKEN_TITULAR")) ? "titular"
      : null;
    if (!rol) return error("El enlace no es válido.", 404);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
    const almacen = admin.storage.from(BUCKET);
    const ruta = (nombre: string) => `${CARPETA}/${nombre}`;

    const leerJson = async <T>(nombre: string): Promise<T | null> => {
      const { data } = await almacen.download(ruta(nombre));
      if (!data) return null;
      try { return JSON.parse(await data.text()) as T; } catch { return null; }
    };
    const leerImagen = async (nombre: string, tipo: string) => {
      const { data } = await almacen.download(ruta(nombre));
      if (!data) return null;
      return `data:${tipo};base64,${base64De(new Uint8Array(await data.arrayBuffer()))}`;
    };

    // El texto: el congelado si el titular ya firmó; si no, el de los secretos.
    const congelado = await leerJson<{ acuerdo: Acuerdo; sha256: string }>("texto.json");
    const acuerdo = congelado?.acuerdo ?? armarAcuerdo(datosDesdeSecretos());
    const sha256 = congelado?.sha256 ?? await sha256Hex(textoPlano(acuerdo));
    const incompleto = faltantesDe(acuerdo);

    const firmas = {
      titular: await leerJson<Registro>("titular.json"),
      empresa: await leerJson<Registro>("empresa.json"),
    };
    const publico = async (r: Registro | null, r2: Rol) => r && ({
      nombre: r.nombre, documento: r.documento, firmadoEn: r.firmadoEn, ip: r.ip,
      firmaImagen: await leerImagen(`${r2}-firma.png`, "image/png"),
    });

    const accion = String(cuerpo.accion ?? "");

    // El correo de la empresa no se escribe al firmar: es siempre el de
    // ingreso de su representante, y ahí llegan su copia y las notificaciones.
    const correoEmpresa = env("ACUERDO_REPRESENTANTE_CORREO").toLowerCase();
    const correoFijo = rol === "empresa" && correoValido(correoEmpresa) ? correoEmpresa : null;

    if (accion === "abrir") {
      return responder({
        ok: true,
        rol,
        correoFijo,
        acuerdo,
        sha256,
        incompleto,
        // La empresa firma sobre el texto que el titular ya firmó.
        esperaTitular: rol === "empresa" && !firmas.titular,
        firmas: { titular: await publico(firmas.titular, "titular"), empresa: await publico(firmas.empresa, "empresa") },
        declaraciones: { firma: DECLARACION_FIRMA },
      });
    }

    if (accion !== "firmar") return error("Acción no válida.");

    if (firmas[rol]) return error("Este acuerdo ya fue firmado con este enlace.", 409);
    if (incompleto) return error("El acuerdo todavía tiene datos por completar. No se puede firmar así.", 409);
    if (rol === "empresa" && !firmas.titular) return error("El titular aún no ha firmado. Intente más tarde.", 409);

    const nombre = linea(cuerpo.nombre, 120);
    const documento = soloDigitos(cuerpo.documento).slice(0, 15);
    const correo = correoFijo ?? linea(cuerpo.correo, 254).toLowerCase();
    const firmaImagen = String(cuerpo.firmaImagen ?? "");


    if (nombre.length < 5) return error("Escriba su nombre completo.");
    if (documento.length < 5) return error("Escriba su número de cédula.");
    if (documento !== cedulaEsperada(rol)) {
      return error("La cédula no coincide con la de la persona que figura en el acuerdo. Solo ella puede firmarlo.");
    }
    if (!correoValido(correo)) return error("Escriba un correo válido: ahí llega su copia y es el de notificaciones.");
    if (cuerpo.acepta !== true) return error("Marque la casilla de aceptación del acuerdo.");

    if (String(cuerpo.sha256 ?? "") !== sha256) {
      return error("El texto del acuerdo cambió desde que abrió la página. Recargue y léalo de nuevo.", 409);
    }
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firmaImagen) || firmaImagen.length > MAX_FIRMA_CARACTERES) {
      return error("Dibuje su firma en el recuadro.");
    }
    const registro: Registro = {
      rol, nombre, documento, correo,
      firmadoEn: new Date().toISOString(),
      ip: ipDe(req),
      agente: linea(req.headers.get("user-agent"), 300) || null,
      sha256,
      version: VERSION_ACUERDO,
      declaracionFirma: DECLARACION_FIRMA,

    };

    // El bucket se crea la primera vez. Privado y sin políticas: solo entra
    // la llave de servicio.
    const { error: errBucket } = await admin.storage.createBucket(BUCKET, { public: false });
    if (errBucket && !/exist/i.test(errBucket.message)) return error(`No se pudo preparar el almacenamiento: ${errBucket.message}`, 500);

    const subir = (nombreArchivo: string, datos: Uint8Array | string, contentType: string) =>
      almacen.upload(ruta(nombreArchivo), typeof datos === "string" ? new TextEncoder().encode(datos) : datos, {
        contentType, upsert: false,
      });

    // El registro va primero y sin reemplazo: si ya existe, alguien firmó en
    // otra pestaña y aquí no se firma dos veces.
    const { error: errRegistro } = await subir(`${rol}.json`, JSON.stringify(registro, null, 2), "application/json");
    if (errRegistro) {
      if (/exist|duplicate/i.test(errRegistro.message)) return error("Este acuerdo ya fue firmado con este enlace.", 409);
      return error(`No se pudo guardar la firma: ${errRegistro.message}`, 500);
    }
    const firmaBytes = bytesDeDataUri(firmaImagen);
    const f1 = await subir(`${rol}-firma.png`, firmaBytes, "image/png");
    if (f1.error) console.error("No se guardó la imagen de la firma:", f1.error.message);
    if (rol === "titular" && !congelado) {
      const { error: errTexto } = await subir("texto.json", JSON.stringify({ acuerdo, sha256 }), "application/json");
      if (errTexto) console.error("No se congeló el texto:", errTexto.message);
    }

    // ── Avisos ──────────────────────────────────────────────────────────────
    const todas = { ...firmas, [rol]: registro } as Record<Rol, Registro | null>;
    const completo = Boolean(todas.titular && todas.empresa);
    const fila = (r: Registro | null, r2: Rol) => r
      ? `<p style="margin:0 0 8px"><strong>${ROTULO[r2]}:</strong> ${escapeHtml(r.nombre)} · C.C. ${escapeHtml(r.documento)}<br>`
        + `Firmó el ${escapeHtml(fechaCo(r.firmadoEn))} · IP ${escapeHtml(r.ip ?? "no disponible")}<br>`
        + `Correo: ${escapeHtml(r.correo ?? "")}<br><span style="color:#5f6368;font-size:12px">${escapeHtml(r.agente ?? "")}</span></p>`
      : `<p style="margin:0 0 8px"><strong>${ROTULO[r2]}:</strong> pendiente de firma.</p>`;
    const constancia = `
      <h3 style="font-size:13px;margin:18px 0 6px">CONSTANCIA DE FIRMA ELECTRÓNICA</h3>
      ${fila(todas.titular, "titular")}${fila(todas.empresa, "empresa")}
      <p style="margin:0 0 8px;font-size:12px;color:#5f6368;word-break:break-all">Huella SHA-256 del texto firmado: ${sha256}<br>Versión: ${VERSION_ACUERDO}</p>`;
    const encabezado = `<p><strong>${escapeHtml(nombre)}</strong> (C.C. ${escapeHtml(documento)}) firmó el acuerdo de licencia de uso del software como ${ROTULO[rol]}, el ${escapeHtml(fechaCo(registro.firmadoEn))}.</p>`
      + `<p>${completo ? "El acuerdo quedó firmado por ambas partes." : "Falta la firma de la otra parte."}</p>`;
    const textoCorreo = `${nombre} (C.C. ${documento}) firmó el acuerdo como ${ROTULO[rol]} el ${fechaCo(registro.firmadoEn)}.\n`
      + `${completo ? "El acuerdo quedó firmado por ambas partes." : "Falta la firma de la otra parte."}\n\nHuella SHA-256: ${sha256}\n\n${textoPlano(acuerdo)}`;
    const asunto = `Acuerdo de licencia firmado por ${rol === "empresa" ? "la empresa" : "el titular"}`;

    const envios = [
      // Al titular: siempre, con la imagen de la firma adjunta.
      enviarCorreo({
        para: env("ACUERDO_CORREO_AVISO", "cristiandel48@gmail.com"),
        asunto,
        texto: textoCorreo,
        html: marco(encabezado + constancia + htmlAcuerdo(acuerdo)),
        adjuntos: [
          { filename: `firma-${rol}.png`, contentType: "image/png", content: base64De(firmaBytes), encoding: "base64" },
        ],
      }),
    ];
    // A quien firma, su copia íntegra.
    const copias = [correo]
      .filter((c) => c && correoValido(c) && c !== env("ACUERDO_CORREO_AVISO", "cristiandel48@gmail.com").toLowerCase());
    for (const destino of copias) {
      envios.push(enviarCorreo({
        para: destino,
        asunto: "Copia del acuerdo de licencia que firmo",
        texto: `Esta es su copia del acuerdo que firmó el ${fechaCo(registro.firmadoEn)}.\n\nHuella SHA-256: ${sha256}\n\n${textoPlano(acuerdo)}`,
        html: marco(`<p>Esta es su copia íntegra del acuerdo que firmó. Consérvela.</p>` + constancia + htmlAcuerdo(acuerdo)),
      }));
    }
    const resultados = await Promise.all(envios);
    for (const r of resultados) if (!r.enviado || r.motivo) console.warn("Aviso de firma:", JSON.stringify(r));

    return responder({
      ok: true,
      firmadoEn: registro.firmadoEn,
      completo,
      avisoEnviado: resultados[0].enviado,
      copiaEnviada: resultados.length > 1 ? resultados[1].enviado : null,
    });
  } catch (fallo) {
    console.error("firma-acuerdo:", fallo);
    return error("Ocurrió un error inesperado. Intente de nuevo.", 500);
  }
}

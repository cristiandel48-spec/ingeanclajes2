import Icono from "../../components/ui/Icono";
// Administración del equipo: crear cuentas y decidir a qué módulos entra cada
// persona. Solo la ve quien tiene rol Administrador.
import AvisoFlujo from "../../components/AvisoFlujo";
import LBL from "../../components/ui/LBL";
import { Button, Sheet, Input, aviso } from "../../components/ui";
import { useAccionesPantalla } from "../../context/accionesPantalla";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { B, CD, SI, ST } from "../../styles/tokens";
import { NAV_SECTIONS } from "../../config/navigation";
import CampoTexto from "../../components/ui/CampoTexto";
import OptimizarFotos from "../../components/OptimizarFotos";
import { MODULOS_CONTADOR, MODULOS_MINIMOS, MODULOS_SOLO_ADMIN, ROLES, ROL_LABEL, sinCuentasSoporte } from "../../lib/permisos";
import { avisoNombre, normalizarNombrePropio } from "../../lib/normalizarEntrada";
import {
  actualizarUsuario, cambiarClave, crearUsuario, desactivarUsuario,
  eliminarUsuario, enviarCotizacionPorCorreo, listarUsuarios, reactivarUsuario,
} from "../../lib/backend/usuarios";
import { ASUNTO_NOVEDADES, textoCorreoNovedades } from "../../lib/novedades";
import { resolverEstadoConexionUsuario } from "../../lib/actividadConexiones";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { useSubirAlFormulario } from "../../hooks/useSubirAlFormulario";
import { confirmar } from "../../lib/dialogos";

const FORM_VACIO = {
  nombre: "", email: "", clave: "", rol: "operator",
  modulos: [...MODULOS_MINIMOS], enviarCorreo: true,
};

export default function Usuarios({ ctx }) {
  const {
    membresia,
    usuariosEnLinea = {},
    ultimasConexiones = {},
    cotizaciones = [],
    informes = [],
    obras = [],
    certs = [],
    horarios = [],
    esSuperAdminCristian = false,
    cerrarSesionRemota,
    appBloqueada,
    setAppBloqueada,
  } = ctx;
  const isMobile = useIsMobile();
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  const [form, setForm] = useState(FORM_VACIO);
  const [editId, setEditId] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  // El formulario sale arriba de la lista. Con muchos usuarios, al darle
  // «Editar» a uno de los de abajo el formulario se abria fuera de la vista y
  // habia que subir a buscarlo: ahora la pantalla sube sola hasta el y deja
  // el cursor en el primer campo. Corre tambien al pasar de un usuario a otro.
  // Tambien al volver a darle «Editar» a la misma persona tras haber bajado.
  const [formRef, subirAlFormulario] = useSubirAlFormulario();

  const usuariosEnLineaIds = useMemo(() => {
    const vistos = new Set();
    if (membresia?.user_id) vistos.add(membresia.user_id);
    Object.values(usuariosEnLinea || {}).forEach((u) => {
      if (u?.userId) vistos.add(u.userId);
    });
    return vistos;
  }, [usuariosEnLinea, membresia]);

  const recargar = useCallback(async () => {
    setCargando(true);
    try {
      setUsuarios(await listarUsuarios());
      setErrorCarga(null);
    } catch (e) {
      setErrorCarga(e);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { recargar(); }, [recargar]);

  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setEditId(null);
    setMensaje(null);
    setAbierto(true);
    subirAlFormulario();
  };

  const abrirEdicion = (u) => {
    setForm({
      nombre: u.nombre || "",
      email: u.email || "",
      clave: "",
      rol: u.role,
      modulos: u.modulos ?? [...MODULOS_MINIMOS],
      enviarCorreo: true,
    });
    setEditId(u.user_id);
    setMensaje(null);
    setAbierto(true);
    subirAlFormulario();
  };

  const alternarModulo = (id) => {
    if (MODULOS_MINIMOS.includes(id)) return;
    setForm((p) => ({
      ...p,
      modulos: p.modulos.includes(id)
        ? p.modulos.filter((m) => m !== id)
        : [...p.modulos, id],
    }));
  };

  // Ejecuta una acción y deja el resultado a la vista, sin dejar botones
  // colgados si algo falla.
  const ejecutar = async (accion, exito) => {
    setGuardando(true);
    setMensaje(null);
    try {
      const res = await accion();
      await recargar();
      // Que el correo falle no invalida lo hecho, pero callarlo dejaria a
      // Camila creyendo que la persona ya recibio sus datos.
      const correo = res?.correo;
      if (correo && !correo.enviado && correo.motivo !== "No se solicitó.") {
        setMensaje({
          tono: "falta",
          texto: `${exito} Pero el correo NO salió (${correo.motivo}). Entrégale los datos tú misma.`,
        });
      } else if (correo?.enviado) {
        setMensaje({ tono: "listo", texto: `${exito} Se le envió el correo con sus datos.` });
      } else {
        setMensaje({ tono: "listo", texto: exito });
      }
      return true;
    } catch (e) {
      setMensaje({ tono: "falta", texto: e.message });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const guardar = async () => {
    if (!form.nombre.trim()) return setMensaje({ tono: "falta", texto: "Escribe el nombre de la persona." });
    if (!editId && !form.email.trim()) return setMensaje({ tono: "falta", texto: "Escribe el correo de la persona." });
    if (!editId && form.clave.length < 8) return setMensaje({ tono: "falta", texto: "La contraseña debe tener al menos 8 caracteres." });

    const datos = {
      nombre: normalizarNombrePropio(form.nombre),
      email: form.email.trim(),
      rol: form.rol,
      modulos: form.modulos,
    };

    const ok = editId
      ? await ejecutar(() => actualizarUsuario({ ...datos, userId: editId }), "Cambios guardados.")
      : await ejecutar(
          () => crearUsuario({ ...datos, clave: form.clave, enviarCorreo: form.enviarCorreo }),
          `Cuenta creada para ${datos.email}.`
        );

    if (ok) { setAbierto(false); setEditId(null); }
  };

  // La contraseña nueva se pedía con window.prompt: una ventana del navegador
  // que mostraba lo escrito a la vista y no validaba el largo. Ahora es una
  // hoja del sistema con un campo de contraseña.
  const [claveDe, setClaveDe] = useState(null);
  const [claveTexto, setClaveTexto] = useState("");
  const [claveError, setClaveError] = useState("");
  const nuevaClave = (u) => { setClaveDe(u); setClaveTexto(""); setClaveError(""); };
  const cerrarClave = () => { setClaveDe(null); setClaveTexto(""); setClaveError(""); };
  const confirmarClave = async () => {
    const u = claveDe;
    const clave = claveTexto;
    if (clave.length < 8) { setClaveError("Debe tener al menos 8 caracteres."); return; }
    cerrarClave();
    const avisar = await confirmar({
      titulo: `¿Enviarle la nueva contraseña por correo a ${u.email}?`,
      mensaje: "Aceptar: se la mandamos.\nCancelar: se la entregas tú.",
      textoConfirmar: "Aceptar",
    });
    await ejecutar(
      () => cambiarClave(u.user_id, clave, { email: u.email, nombre: u.nombre || "", enviarCorreo: avisar }),
      `Contraseña cambiada para ${u.email}.`
    );
  };

  const quitarAcceso = async (u) => {
    if (!(await confirmar(`¿Quitar del sistema a ${u.email}?\n\nDeja de entrar de inmediato. La cuenta no se borra, así que puedes volver a darle acceso después.`))) return;
    await ejecutar(() => eliminarUsuario(u.user_id), `${u.email} ya no tiene acceso.`);
  };

  const handleCerrarSesion = async (u) => {
    const nombre = normalizarNombrePropio(u.nombre) || u.email;
    const infoConexion = resolverEstadoConexionUsuario(u, {
      usuariosEnLinea,
      ultimasConexiones,
      colecciones: { cotizaciones, informes, obras, certs, horarios },
      membresiaActual: membresia,
    });
    const estadoTxt = infoConexion.estaEnLinea ? ` (Actualmente EN LÍNEA · ${infoConexion.dispositivo})` : "";
    const confirmado = await confirmar(
      `¿Cerrar la sesión de "${nombre}" (${u.email})${estadoTxt}?\n\n` +
      `Se desconectará de inmediato en su dispositivo y deberá ingresar credenciales de nuevo.`
    );
    if (!confirmado) return;

    try {
      const res = await cerrarSesionRemota(u.user_id, u.email, nombre);
      if (res?.ok) {
        setMensaje({
          tono: "listo",
          texto: `Se ordenó el cierre de sesión inmediato para ${nombre} (${u.email}).`,
        });
      } else {
        setMensaje({
          tono: "falta",
          texto: res?.error || "No se pudo emitir la orden de cierre de sesión.",
        });
      }
    } catch (e) {
      setMensaje({ tono: "falta", texto: e.message || "Error al solicitar cierre de sesión." });
    }
  };

  // Novedades por correo a todo el equipo activo, uno por uno: cada persona
  // recibe el suyo con su nombre y sin ver los correos de los demas. La pausa
  // es la misma del envio de colillas, para no chocar con el limite de Gmail.
  const enviarNovedades = async () => {
    const destinatarios = usuarios.filter((u) => u.activo && u.email);
    if (!destinatarios.length) {
      setMensaje({ tono: "falta", texto: "No hay usuarios activos con correo." });
      return;
    }
    const ok = await confirmar({
      titulo: `¿Enviar las novedades a ${destinatarios.length} personas?`,
      mensaje: `Sale desde el correo de la empresa a:\n${destinatarios.map((u) => u.email).join("\n")}`,
      textoConfirmar: "Enviar",
      destructivo: false,
      textoGuardando: "Enviando…",
    });
    if (!ok) return;

    setGuardando(true);
    setMensaje(null);
    const fallidos = [];
    for (const u of destinatarios) {
      try {
        await enviarCotizacionPorCorreo({
          para: u.email,
          asunto: ASUNTO_NOVEDADES,
          mensaje: textoCorreoNovedades(normalizarNombrePropio(u.nombre), window.location.origin),
          numero: "NOVEDADES",
        });
      } catch (e) {
        fallidos.push(`${u.email} (${e.message})`);
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    setGuardando(false);
    const enviados = destinatarios.length - fallidos.length;
    setMensaje(fallidos.length
      ? { tono: "falta", texto: `Se enviaron ${enviados} de ${destinatarios.length}. No salieron: ${fallidos.join("; ")}` }
      : { tono: "listo", texto: `Novedades enviadas a ${enviados} personas.` });
  };

  const soyYo = (u) => u.user_id === membresia?.user_id;

  // Los botones van en la barra de arriba, como en las demas pantallas; antes
  // estaban en un titulo grande que repetia el nombre del modulo.
  const accionesRef = useRef({});
  useEffect(() => { accionesRef.current = { enviarNovedades, abrirNuevo }; });
  useAccionesPantalla(
    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
      {/* Con icono: en el telefono queda solo el sobre y el titulo cabe. */}
      <Button variante="texto" tam="sm" icono="correo" title="Enviar novedades por correo" disabled={guardando || cargando} onClick={() => accionesRef.current.enviarNovedades()}>
        {guardando ? "Enviando…" : "Enviar novedades por correo"}
      </Button>
      <Button variante="oscuro" tam="sm" icono="mas" onClick={() => accionesRef.current.abrirNuevo()}>
        Nuevo usuario
      </Button>
    </div>,
    [guardando, cargando]
  );

  return (
    <div
      style={{
        maxWidth: 1360,
        margin: "0 auto",
        padding: isMobile ? "12px 8px 24px" : "16px 16px 28px",
        width: "100%",
        boxSizing: "border-box",
      }}
    >

      {esSuperAdminCristian && (
        <div
          style={{
            ...CD,
            marginBottom: 20,
            border: "1px solid rgba(16, 185, 129, 0.4)",
            background: "rgba(16, 185, 129, 0.06)",
            padding: "16px 20px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "var(--success)",
                  boxShadow: "0 0 10px #10b981",
                  display: "inline-block",
                }}
              />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)" }}>
                  Monitoreo de Conexiones en Vivo
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  Solo visible para <strong>cristiandel48@gmail.com</strong>. Detecta en tiempo real quién tiene el ERP abierto y permite cerrar sesiones remotas.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  background: "var(--success)",
                  color: "#ffffff",
                  padding: "5px 14px",
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                ● {usuariosEnLineaIds.size} {usuariosEnLineaIds.size === 1 ? "usuario en línea" : "usuarios en línea"}
              </span>
            </div>
          </div>

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid rgba(16, 185, 129, 0.2)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: appBloqueada ? "#ef4444" : "var(--text-main)" }}>
                  Estado de la Plataforma (Apagado remoto): {appBloqueada ? "APAGADA / BLOQUEADA" : "ACTIVA"}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  {appBloqueada
                    ? "El sistema está apagado. Nadie más puede ver nada (pantalla blanca)."
                    : "Si se apaga, todos los usuarios verán una pantalla en blanco y no podrán entrar."}
                </div>
              </div>
              <button
                disabled={guardando}
                onClick={async () => {
                  const nuevoEstado = !appBloqueada;
                  const mensajeConfirm = nuevoEstado
                    ? {
                        titulo: "¿Apagar la aplicación?",
                        mensaje: "Nadie salvo tú podrá entrar y verán la pantalla en blanco.",
                        destructivo: true,
                      }
                    : "¿Reactivar el acceso a todos los usuarios?";
                  if (await confirmar(mensajeConfirm)) {
                    setGuardando(true);
                    try {
                      await setAppBloqueada(nuevoEstado);
                      aviso.exito(nuevoEstado ? "La aplicación quedó apagada." : "La aplicación quedó activa de nuevo.");
                    } catch (e) {
                      alert("Error al cambiar estado: " + (e.message || e));
                    } finally {
                      setGuardando(false);
                    }
                  }
                }}
                style={{
                  ...B(appBloqueada ? "#10b981" : "#ef4444"),
                  padding: "8px 18px", fontSize: 13,
                  opacity: guardando ? 0.7 : 1,
                  cursor: guardando ? "wait" : "pointer",
                }}
              >
                {guardando ? "Guardando..." : appBloqueada ? "Reactivar Sistema" : "Apagar Sistema Ahora"}
              </button>
            </div>
          </div>
        </div>
      )}

      <AvisoFlujo tono="info" titulo="Cada persona ve solo lo que le marques">
        El Administrador ve todo y puede crear usuarios. A los demás les marcas los módulos uno
        por uno, y entran directo al primero que les hayas marcado.
        <div style={{ marginTop: 5 }}>
          El <strong>Dashboard no se puede asignar</strong>: resume la plata de la empresa —cobros
          pendientes, totales— y es solo del Administrador. Si no le marcas ningún módulo a alguien,
          al entrar verá un aviso de que le falta acceso.
        </div>
      </AvisoFlujo>

      {mensaje && (
        <AvisoFlujo tono={mensaje.tono} titulo={mensaje.tono === "listo" ? "Listo" : "No se pudo"}>
          {mensaje.texto}
        </AvisoFlujo>
      )}

      {errorCarga && (
        <AvisoFlujo tono="falta" titulo="No se pudo cargar el equipo">
          {errorCarga.message}
        </AvisoFlujo>
      )}

      {abierto && (
        <div ref={formRef} style={{ ...CD, marginBottom: 20, scrollMarginTop: 16 }}>
          <div style={ST}>{editId ? "Editar acceso" : "Nuevo usuario"}</div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <CampoTexto
              label="Nombre"
              valor={form.nombre}
              onChange={(v) => setForm({ ...form, nombre: v })}
              normalizar={normalizarNombrePropio}
              revisar={avisoNombre}
              placeholder="Camila Montoya"
              autoCapitalize="words"
            />
            <div>
              <LBL>Correo</LBL>
              <input type="email" value={form.email} disabled={Boolean(editId)}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="persona@ingeanclajessas.com"
                style={{ ...SI, ...(editId ? { background: "var(--surface-subtle)", color: "var(--text-muted)" } : {}) }} />
              {editId && <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>El correo no se puede cambiar.</div>}
            </div>
            {!editId && (
              <div>
                <LBL>Contraseña provisional</LBL>
                <input value={form.clave} onChange={(e) => setForm({ ...form, clave: e.target.value })}
                  placeholder="Mínimo 8 caracteres" style={SI} />
                <label style={{ display: "flex", alignItems: "flex-start", gap: 7, marginTop: 7, fontSize: 12, color: "var(--text-main)", cursor: "pointer" }}>
                  <input type="checkbox" checked={form.enviarCorreo} style={{ marginTop: 2 }}
                    onChange={(e) => setForm({ ...form, enviarCorreo: e.target.checked })} />
                  <span>
                    Enviarle estos datos por correo desde la cuenta de la empresa.
                    {form.enviarCorreo && (
                      <span style={{ display: "block", color: "var(--text-muted)", marginTop: 3 }}>
                        La contraseña queda escrita en su bandeja de entrada. El correo le pide cambiarla al entrar.
                      </span>
                    )}
                    {!form.enviarCorreo && (
                      <span style={{ display: "block", color: "var(--text-muted)", marginTop: 3 }}>
                        Anótala y entrégasela tú.
                      </span>
                    )}
                  </span>
                </label>
              </div>
            )}
            <div>
              <LBL>Rol</LBL>
              <select
                value={form.rol}
                onChange={(e) => {
                  const nuevoRol = e.target.value;
                  setForm((p) => ({
                    ...p,
                    rol: nuevoRol,
                    modulos: nuevoRol === "contador" ? [...MODULOS_CONTADOR] : p.modulos,
                  }));
                }}
                style={SI}
              >
                {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                {ROLES.find((r) => r.id === form.rol)?.detalle}
              </div>
            </div>
          </div>

          {form.rol === "admin" ? (
            <AvisoFlujo tono="info" titulo="El Administrador entra a todo">
              No hay que marcar módulos: los ve todos y además puede crear usuarios y cambiar permisos.
            </AvisoFlujo>
          ) : (
            <div style={{ marginBottom: 14 }}>
              <LBL>Módulos a los que entra</LBL>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 14, marginTop: 8 }}>
                {NAV_SECTIONS
                  .map((s) => ({ ...s, items: s.items.filter((i) => !MODULOS_SOLO_ADMIN.includes(i.id)) }))
                  .filter((s) => s.items.length > 0)
                  .map((seccion) => (
                  <div key={seccion.title} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".07em", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 7 }}>
                      {seccion.title}
                    </div>
                    {seccion.items.filter((item) => !MODULOS_SOLO_ADMIN.includes(item.id)).map((item) => {
                      const fijo = MODULOS_MINIMOS.includes(item.id);
                      return (
                        <label key={item.id} style={{
                          display: "flex", alignItems: "center", gap: 8, padding: "4px 0",
                          fontSize: 12, color: fijo ? "var(--text-muted)" : "var(--text-main)",
                          cursor: fijo ? "default" : "pointer",
                        }}>
                          <input type="checkbox" disabled={fijo}
                            checked={fijo || form.modulos.includes(item.id)}
                            onChange={() => alternarModulo(item.id)} />
                          {item.label}{fijo && " (siempre)"}
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 10 }}>
            <button style={B("#4ade80", "#0f2d1a")} onClick={guardar} disabled={guardando}>
              {guardando ? "Guardando…" : editId ? "Guardar cambios" : "Crear usuario"}
            </button>
            <button style={{ ...B("var(--surface-subtle)", "var(--text-muted)"), border: "1px solid var(--border)" }} onClick={() => { setAbierto(false); setEditId(null); }} disabled={guardando}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {cargando ? (
        <div style={{ ...CD, color: "var(--text-muted)", fontSize: 13 }}>Cargando el equipo…</div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {(esSuperAdminCristian ? usuarios : sinCuentasSoporte(usuarios)).map((u) => {
            const modulos = u.role === "admin" || u.modulos == null ? null : u.modulos;
            const esMiUsuario = soyYo(u);
            const esAdminOdueno = esSuperAdminCristian || membresia?.role === "admin";
            const infoConexion = esAdminOdueno
              ? resolverEstadoConexionUsuario(u, {
                  usuariosEnLinea,
                  ultimasConexiones,
                  colecciones: { cotizaciones, informes, obras, certs, horarios },
                  membresiaActual: membresia,
                })
              : null;
            const estaEnLinea = Boolean(infoConexion?.estaEnLinea);
            const textoUltimaConexion = infoConexion?.textoUltimaConexion || "Sin registro previo";
            const dispositivo = infoConexion?.dispositivo || "Computador";
            return (
              <div key={u.user_id} style={{ ...CD, opacity: u.activo ? 1 : 0.6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)" }}>
                        {normalizarNombrePropio(u.nombre) || u.email}
                      </span>
                      {esMiUsuario && <span style={{ fontSize: 11, fontWeight: 600, color: "var(--accent, #f47c20)" }}> · tú</span>}
                      {esAdminOdueno && (
                        estaEnLinea ? (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              padding: "2px 9px",
                              borderRadius: 999,
                              background: "rgba(34, 197, 94, 0.15)",
                              color: "var(--success)",
                              border: "1px solid rgba(34, 197, 94, 0.3)",
                              fontSize: 11,
                              fontWeight: 600,
                            }}
                            title={`Conectado en tiempo real desde ${dispositivo}`}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--success)", boxShadow: "0 0 6px #16a34a" }} />
                            En línea · {dispositivo} {esMiUsuario ? "(esta sesión)" : ""}
                          </span>
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              padding: "2px 9px",
                              borderRadius: 999,
                              background: "var(--surface-subtle)",
                              color: "var(--text-muted)",
                              border: "1px solid var(--border)",
                              fontSize: 11,
                            }}
                            title={`Última hora de conexión registrada: ${textoUltimaConexion} (${dispositivo})`}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--text-quaternary)" }} />
                            Desconectado · Última vez: {textoUltimaConexion}
                          </span>
                        )
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{u.email}</div>
                    {esAdminOdueno && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span>Última hora de conexión:</span>
                        <strong style={{ color: estaEnLinea ? "#16a34a" : "var(--text-main)" }}>
                          {estaEnLinea ? `Conectado ahora (${dispositivo})` : `${textoUltimaConexion} (${dispositivo})`}
                        </strong>
                      </div>
                    )}
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                      <strong style={{ color: "var(--text-main)" }}>{ROL_LABEL[u.role] || u.role}</strong>
                      {!u.activo && <span style={{ color: "var(--danger)" }}> · acceso suspendido</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, lineHeight: 1.5 }}>
                      {modulos === null
                        ? "Entra a todos los módulos."
                        : modulos.length === 0
                          ? "Sin módulos asignados."
                          : `Entra a: ${modulos.length} módulo(s).`}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
                    <button style={{ ...B("rgba(37, 99, 235, 0.15)", "#60a5fa"), border: "1px solid rgba(37, 99, 235, 0.3)", fontSize: 12, padding: "7px 13px" }}
                      onClick={() => abrirEdicion(u)} disabled={guardando}>Editar</button>
                    <button style={{ ...B("var(--surface-subtle)", "var(--text-muted)"), border: "1px solid var(--border)", fontSize: 12, padding: "7px 13px" }}
                      onClick={() => nuevaClave(u)} disabled={guardando}>Cambiar contraseña</button>
                    {esSuperAdminCristian && !soyYo(u) && (
                      <button
                        style={{
                          ...B("rgba(225, 29, 72, 0.12)", "#e11d48"),
                          border: "1px solid rgba(225, 29, 72, 0.3)",
                          fontSize: 12,
                          padding: "7px 13px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                        title={estaEnLinea ? "Cerrar sesión de inmediato en el dispositivo de este usuario" : "Forzar desconexión remota"}
                        onClick={() => handleCerrarSesion(u)}
                        disabled={guardando}
                      >
                        <Icono nombre="salir" size={14} style={{ display: "inline-block", verticalAlign: "-2px", marginRight: 4 }} />Cerrar sesión
                      </button>
                    )}
                    {!soyYo(u) && (u.activo ? (
                      <button style={{ ...B("rgba(245, 158, 11, 0.15)", "#fbbf24"), border: "1px solid rgba(245, 158, 11, 0.3)", fontSize: 12, padding: "7px 13px" }}
                        onClick={() => ejecutar(() => desactivarUsuario(u.user_id), `${u.email} quedó suspendido.`)}
                        disabled={guardando}>Suspender</button>
                    ) : (
                      <button style={{ ...B("rgba(34, 197, 94, 0.15)", "var(--green-700, #4ade80)"), border: "1px solid rgba(34, 197, 94, 0.3)", fontSize: 12, padding: "7px 13px" }}
                        onClick={() => ejecutar(() => reactivarUsuario(u.user_id), `${u.email} volvió a tener acceso.`)}
                        disabled={guardando}>Reactivar</button>
                    ))}
                    {!soyYo(u) && (
                      <button style={{ ...B("rgba(239, 68, 68, 0.15)", "#ef4444"), border: "1px solid rgba(239, 68, 68, 0.3)", fontSize: 12, padding: "7px 13px" }}
                        onClick={() => quitarAcceso(u)} disabled={guardando}>Quitar</button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Herramienta de mantenimiento. Vive aqui porque esta pantalla ya es
          solo para administradores y reescribe datos de toda la empresa. */}
      <OptimizarFotos ctx={ctx} />

      <Sheet
        abierta={Boolean(claveDe)}
        onCerrar={cerrarClave}
        titulo="Nueva contraseña"
        subtitulo={claveDe ? `Para ${claveDe.email}. Anótala: no se puede volver a ver.` : ""}
        pie={
          <>
            <Button variante="secondary" onClick={cerrarClave}>Cancelar</Button>
            <Button variante="primary" onClick={confirmarClave} disabled={!claveTexto}>Cambiar contraseña</Button>
          </>
        }
      >
        <form onSubmit={(e) => { e.preventDefault(); confirmarClave(); }}>
          <Input
            label="Contraseña"
            type="password"
            autoComplete="new-password"
            value={claveTexto}
            onChange={(e) => { setClaveTexto(e.target.value); if (claveError) setClaveError(""); }}
            ayuda="Mínimo 8 caracteres."
            error={claveError}
            obligatorio
          />
        </form>
      </Sheet>
    </div>
  );
}

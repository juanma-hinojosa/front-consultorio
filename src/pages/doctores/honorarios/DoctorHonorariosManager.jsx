import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { toast } from "react-toastify";

const API_URL = `${import.meta.env.VITE_API_URL}/api/finance/honorarios-doctor`;
const TIME_ZONE = "America/Argentina/Buenos_Aires";

const PERIODOS = [
  { value: "hoy", label: "Hoy" },
  { value: "ultimos7dias", label: "Últimos 7 días" },
  { value: "ultimoMes", label: "Último mes" },
  { value: "ultimoSemestre", label: "Último semestre" },
  { value: "ultimoAnio", label: "Último año" },
];

const formatearMoneda = (importe) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(importe) || 0);

const obtenerFechaHoy = () => {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const parte = (tipo) => partes.find((item) => item.type === tipo)?.value;
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
};

const formatearFecha = (fecha) => {
  if (!fecha) return "No registrada";

  // Los días de Appointment se almacenan como YYYY-MM-DD, sin hora.
  if (typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    const [anio, mes, dia] = fecha.split("-").map(Number);
    return new Intl.DateTimeFormat("es-AR", {
      timeZone: TIME_ZONE,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(anio, mes - 1, dia, 12));
  }

  const fechaConvertida = new Date(fecha);
  if (Number.isNaN(fechaConvertida.getTime())) return "Fecha inválida";

  return new Intl.DateTimeFormat("es-AR", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(fechaConvertida);
};

const obtenerId = (valor) => {
  if (!valor) return "";
  return String(valor._id || valor.id || valor);
};

const DoctorHonorariosManager = () => {
  const [honorarios, setHonorarios] = useState([]);
  const [periodoActivo, setPeriodoActivo] = useState("ultimos7dias");
  const [modoPersonalizado, setModoPersonalizado] = useState(false);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(null);

  const cargarHonorarios = useCallback(async (parametros) => {
    if (requestRef.current) requestRef.current.abort();

    const controller = new AbortController();
    requestRef.current = controller;

    const token = localStorage.getItem("token");
    if (!token) {
      setHonorarios([]);
      setError("No se encontró una sesión activa. Iniciá sesión nuevamente.");
      setCargando(false);
      return;
    }

    setCargando(true);
    setError("");

    try {
      const query = new URLSearchParams(parametros).toString();
      const respuesta = await fetch(`${API_URL}?${query}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
        signal: controller.signal,
      });

      const data = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {
        throw new Error(data.error || "No se pudieron cargar los honorarios.");
      }

      if (!Array.isArray(data)) {
        throw new Error("El servidor devolvió un formato de respuesta inesperado.");
      }

      setHonorarios(data);
    } catch (err) {
      if (err.name === "AbortError") return;

      console.error("Error al cargar honorarios del doctor:", err);
      setHonorarios([]);
      setError(err.message || "Ocurrió un error al consultar los honorarios.");
      toast.error(err.message || "Error al cargar los honorarios.");
    } finally {
      if (requestRef.current === controller) {
        setCargando(false);
        requestRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    cargarHonorarios({ periodo: "ultimos7dias" });

    return () => {
      if (requestRef.current) requestRef.current.abort();
    };
  }, [cargarHonorarios]);

  const totales = useMemo(() => {
    return honorarios.reduce(
      (acumulado, item) => {
        const importe = Number(item.montoHonorario) || 0;
        acumulado.generado += importe;

        if (item.estado === "Pendiente") {
          acumulado.pendiente += importe;
        } else if (item.estado === "Pagado") {
          acumulado.liquidado += importe;
        }

        return acumulado;
      },
      { generado: 0, pendiente: 0, liquidado: 0 }
    );
  }, [honorarios]);

  const seleccionarPeriodo = (periodo) => {
    setPeriodoActivo(periodo);
    setModoPersonalizado(false);
    cargarHonorarios({ periodo });
  };

  const abrirRangoPersonalizado = () => {
    const hoy = obtenerFechaHoy();
    const primerDiaMes = `${hoy.slice(0, 7)}-01`;

    setPeriodoActivo("personalizado");
    setModoPersonalizado(true);
    setDesde((actual) => actual || primerDiaMes);
    setHasta((actual) => actual || hoy);
  };

  const consultarRango = (e) => {
    e.preventDefault();

    if (!desde || !hasta) {
      toast.warn("Seleccioná las dos fechas para realizar la consulta.");
      return;
    }

    if (desde > hasta) {
      toast.warn("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }

    setPeriodoActivo("personalizado");
    cargarHonorarios({ desde, hasta });
  };

  const nombrePaciente = (paciente) => {
    if (!paciente) return "Paciente no disponible";
    return `${paciente.nombre || ""} ${paciente.apellido || ""}`.trim() || "Paciente sin nombre";
  };

  const estilos = {
    contenedor: {
      width: "100%",
      maxWidth: "1250px",
      margin: "20px auto",
      padding: "clamp(12px, 2.5vw, 24px)",
      boxSizing: "border-box",
      background: "#ffffff",
      borderRadius: "12px",
      boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
      color: "#252525",
      fontFamily: "Arial, sans-serif",
    },
    titulo: {
      margin: "0 0 6px",
      color: "#765584",
      fontSize: "clamp(1.35rem, 3vw, 1.8rem)",
    },
    subtitulo: {
      margin: 0,
      color: "#666",
      fontSize: "0.92rem",
      lineHeight: 1.5,
    },
    botonesPeriodos: {
      display: "flex",
      flexWrap: "wrap",
      gap: "8px",
      margin: "22px 0 14px",
    },
    botonPeriodo: (activo) => ({
      border: activo ? "1px solid #765584" : "1px solid #d7d0dc",
      background: activo ? "#765584" : "#ffffff",
      color: activo ? "#ffffff" : "#594765",
      borderRadius: "7px",
      padding: "9px 13px",
      fontSize: "0.88rem",
      fontWeight: 600,
      cursor: "pointer",
      transition: "background 0.15s ease",
    }),
    botonPersonalizado: (activo) => ({
      border: activo ? "1px solid #51405d" : "1px solid #c9c1ce",
      background: activo ? "#51405d" : "#f7f5f8",
      color: activo ? "#ffffff" : "#51405d",
      borderRadius: "7px",
      padding: "9px 13px",
      fontSize: "0.88rem",
      fontWeight: 600,
      cursor: "pointer",
    }),
    formularioFechas: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "end",
      gap: "12px",
      padding: "14px",
      margin: "0 0 18px",
      border: "1px solid #e6e0e9",
      borderRadius: "9px",
      background: "#faf9fb",
    },
    campoFecha: {
      display: "flex",
      flexDirection: "column",
      gap: "5px",
      flex: "1 1 170px",
      minWidth: "140px",
    },
    label: {
      fontSize: "0.82rem",
      fontWeight: 600,
      color: "#555",
    },
    inputFecha: {
      width: "100%",
      minHeight: "39px",
      boxSizing: "border-box",
      padding: "8px 10px",
      border: "1px solid #ccc",
      borderRadius: "6px",
      background: "#fff",
      color: "#333",
      fontSize: "0.9rem",
    },
    botonConsultar: {
      minHeight: "39px",
      padding: "9px 16px",
      border: "none",
      borderRadius: "6px",
      background: "#765584",
      color: "#fff",
      fontWeight: 600,
      cursor: "pointer",
    },
    resumen: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
      gap: "12px",
      margin: "18px 0 22px",
    },
    tarjeta: {
      padding: "17px",
      border: "1px solid #e8e3eb",
      borderRadius: "9px",
      background: "#fbfafc",
      minWidth: 0,
    },
    tarjetaLabel: {
      margin: "0 0 9px",
      fontSize: "0.87rem",
      color: "#666",
      fontWeight: 600,
    },
    tarjetaImporte: {
      margin: 0,
      fontSize: "clamp(1.25rem, 3vw, 1.65rem)",
      fontWeight: 700,
      overflowWrap: "anywhere",
    },
    encabezadoListado: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "8px",
      margin: "8px 0 12px",
    },
    tituloListado: {
      margin: 0,
      fontSize: "1.08rem",
      color: "#3c3540",
    },
    contador: {
      color: "#777",
      fontSize: "0.85rem",
    },
    tablaContenedor: {
      width: "100%",
      overflowX: "auto",
      border: "1px solid #e7e3e9",
      borderRadius: "8px",
    },
    tabla: {
      width: "100%",
      minWidth: "850px",
      borderCollapse: "collapse",
      fontSize: "0.86rem",
    },
    th: {
      padding: "12px 10px",
      textAlign: "left",
      background: "#f5f2f7",
      color: "#594765",
      fontWeight: 700,
      whiteSpace: "nowrap",
      borderBottom: "1px solid #e5dfe9",
    },
    td: {
      padding: "11px 10px",
      borderBottom: "1px solid #efedf0",
      verticalAlign: "middle",
      color: "#444",
    },
    estado: (estado) => ({
      display: "inline-block",
      padding: "5px 9px",
      borderRadius: "20px",
      background: estado === "Pagado" ? "#e3f4e8" : "#fff2d8",
      color: estado === "Pagado" ? "#246b38" : "#8a5b08",
      fontSize: "0.77rem",
      fontWeight: 700,
      whiteSpace: "nowrap",
    }),
    mensaje: {
      padding: "26px 16px",
      textAlign: "center",
      color: "#666",
      border: "1px dashed #d8d1dc",
      borderRadius: "8px",
      background: "#fcfbfd",
    },
    tarjetaMovil: {
      border: "1px solid #e7e1e9",
      borderRadius: "9px",
      padding: "14px",
      background: "#fff",
      display: "flex",
      flexDirection: "column",
      gap: "9px",
    },
    filaMovil: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: "12px",
      fontSize: "0.87rem",
    },
    etiquetaMovil: {
      color: "#777",
      flex: "0 0 auto",
    },
    valorMovil: {
      color: "#333",
      fontWeight: 600,
      textAlign: "right",
      overflowWrap: "anywhere",
    },
  };

  const renderDetalle = (item) => {
    const turno = item.turno && typeof item.turno === "object" ? item.turno : null;
    const paciente = item.paciente && typeof item.paciente === "object" ? item.paciente : null;

    return {
      id: item._id || `${obtenerId(item.transaccion)}-${item.referenciaPago}`,
      paciente: nombrePaciente(paciente),
      dni: paciente?.dni || "No registrado",
      tratamiento: item.nombreTratamiento || item.transaccion?.concepto || "Tratamiento no registrado",
      fechaPago: formatearFecha(item.fechaPagoPaciente),
      fechaTurno: turno?.dia ? formatearFecha(turno.dia) : "No disponible",
      horario: turno?.horario || "—",
      montoCobrado: Number(item.montoCobrado) || 0,
      porcentaje: Number(item.porcentajeAplicado) || 0,
      honorario: Number(item.montoHonorario) || 0,
      estado: item.estado || "Pendiente",
      fechaLiquidacion: item.fechaLiquidacion ? formatearFecha(item.fechaLiquidacion) : "—",
    };
  };

  const detalles = honorarios.map(renderDetalle);

  return (
    <div style={estilos.contenedor}>
      <div>
        <h2 style={estilos.titulo}>Mis honorarios</h2>
        <p style={estilos.subtitulo}>
          Consultá los honorarios generados por los pagos de tus tratamientos y revisá cuáles están pendientes de liquidación.
        </p>
      </div>

      <div style={estilos.botonesPeriodos}>
        {PERIODOS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => seleccionarPeriodo(item.value)}
            disabled={cargando}
            style={{
              ...estilos.botonPeriodo(periodoActivo === item.value && !modoPersonalizado),
              opacity: cargando ? 0.7 : 1,
            }}
          >
            {item.label}
          </button>
        ))}

        <button
          type="button"
          onClick={abrirRangoPersonalizado}
          style={estilos.botonPersonalizado(modoPersonalizado)}
        >
          Rango personalizado
        </button>
      </div>

      {modoPersonalizado && (
        <form onSubmit={consultarRango} style={estilos.formularioFechas}>
          <div style={estilos.campoFecha}>
            <label htmlFor="honorarios-desde" style={estilos.label}>Desde</label>
            <input
              id="honorarios-desde"
              type="date"
              value={desde}
              max={hasta || obtenerFechaHoy()}
              onChange={(e) => setDesde(e.target.value)}
              style={estilos.inputFecha}
              required
            />
          </div>

          <div style={estilos.campoFecha}>
            <label htmlFor="honorarios-hasta" style={estilos.label}>Hasta</label>
            <input
              id="honorarios-hasta"
              type="date"
              value={hasta}
              min={desde || undefined}
              max={obtenerFechaHoy()}
              onChange={(e) => setHasta(e.target.value)}
              style={estilos.inputFecha}
              required
            />
          </div>

          <button type="submit" disabled={cargando} style={{ ...estilos.botonConsultar, opacity: cargando ? 0.7 : 1 }}>
            {cargando ? "Consultando..." : "Consultar período"}
          </button>
        </form>
      )}

      <div style={estilos.resumen}>
        <div style={estilos.tarjeta}>
          <p style={estilos.tarjetaLabel}>Honorarios generados</p>
          <p style={{ ...estilos.tarjetaImporte, color: "#765584" }}>{formatearMoneda(totales.generado)}</p>
        </div>

        <div style={estilos.tarjeta}>
          <p style={estilos.tarjetaLabel}>Pendientes de liquidación</p>
          <p style={{ ...estilos.tarjetaImporte, color: "#a66b13" }}>{formatearMoneda(totales.pendiente)}</p>
        </div>

        <div style={estilos.tarjeta}>
          <p style={estilos.tarjetaLabel}>Ya liquidados</p>
          <p style={{ ...estilos.tarjetaImporte, color: "#287a43" }}>{formatearMoneda(totales.liquidado)}</p>
        </div>
      </div>

      <div style={estilos.encabezadoListado}>
        <h3 style={estilos.tituloListado}>Detalle de honorarios</h3>
        <span style={estilos.contador}>
          {detalles.length} {detalles.length === 1 ? "registro" : "registros"}
        </span>
      </div>

      {cargando ? (
        <div style={estilos.mensaje}>Cargando honorarios...</div>
      ) : error ? (
        <div style={{ ...estilos.mensaje, color: "#a33b3b" }}>
          {error}
          <div style={{ marginTop: "12px" }}>
            <button
              type="button"
              onClick={() => modoPersonalizado ? cargarHonorarios({ desde, hasta }) : cargarHonorarios({ periodo: periodoActivo || "ultimos7dias" })}
              style={estilos.botonConsultar}
            >
              Reintentar
            </button>
          </div>
        </div>
      ) : detalles.length === 0 ? (
        <div style={estilos.mensaje}>
          No hay honorarios registrados para el período seleccionado.
        </div>
      ) : (
        <>
          {/* Tabla para pantallas medianas y grandes. */}
          <div className="doctor-honorarios-tabla" style={estilos.tablaContenedor}>
            <table style={estilos.tabla}>
              <thead>
                <tr>
                  <th style={estilos.th}>Fecha de pago</th>
                  <th style={estilos.th}>Paciente</th>
                  <th style={estilos.th}>Tratamiento</th>
                  <th style={estilos.th}>Fecha del turno</th>
                  <th style={estilos.th}>Pago paciente</th>
                  <th style={estilos.th}>Porcentaje</th>
                  <th style={estilos.th}>Tu honorario</th>
                  <th style={estilos.th}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {detalles.map((item) => (
                  <tr key={item.id}>
                    <td style={estilos.td}>{item.fechaPago}</td>
                    <td style={estilos.td}>
                      <strong>{item.paciente}</strong>
                      <div style={{ color: "#888", fontSize: "0.78rem", marginTop: "3px" }}>DNI: {item.dni}</div>
                    </td>
                    <td style={estilos.td}>{item.tratamiento}</td>
                    <td style={estilos.td}>
                      {item.fechaTurno}
                      <div style={{ color: "#888", fontSize: "0.78rem", marginTop: "3px" }}>{item.horario}</div>
                    </td>
                    <td style={estilos.td}>{formatearMoneda(item.montoCobrado)}</td>
                    <td style={estilos.td}>{item.porcentaje}%</td>
                    <td style={{ ...estilos.td, color: "#287a43", fontWeight: 700, whiteSpace: "nowrap" }}>
                      {formatearMoneda(item.honorario)}
                    </td>
                    <td style={estilos.td}>
                      <span style={estilos.estado(item.estado)}>{item.estado}</span>
                      {item.estado === "Pagado" && item.fechaLiquidacion !== "—" && (
                        <div style={{ color: "#888", fontSize: "0.75rem", marginTop: "4px" }}>
                          Liquidado: {item.fechaLiquidacion}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas para pantallas pequeñas. */}
          <div className="doctor-honorarios-movil" style={{ display: "none", flexDirection: "column", gap: "10px" }}>
            {detalles.map((item) => (
              <article key={item.id} style={estilos.tarjetaMovil}>
                <div style={{ ...estilos.filaMovil, alignItems: "center" }}>
                  <strong style={{ color: "#765584", fontSize: "0.95rem" }}>{item.tratamiento}</strong>
                  <span style={estilos.estado(item.estado)}>{item.estado}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>Paciente</span>
                  <span style={estilos.valorMovil}>{item.paciente}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>DNI</span>
                  <span style={estilos.valorMovil}>{item.dni}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>Fecha de pago</span>
                  <span style={estilos.valorMovil}>{item.fechaPago}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>Turno</span>
                  <span style={estilos.valorMovil}>{item.fechaTurno} · {item.horario}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>Pago del paciente</span>
                  <span style={estilos.valorMovil}>{formatearMoneda(item.montoCobrado)}</span>
                </div>
                <div style={estilos.filaMovil}>
                  <span style={estilos.etiquetaMovil}>Porcentaje aplicado</span>
                  <span style={estilos.valorMovil}>{item.porcentaje}%</span>
                </div>
                <div style={{ ...estilos.filaMovil, borderTop: "1px solid #eee", paddingTop: "9px" }}>
                  <strong style={{ color: "#287a43" }}>Tu honorario</strong>
                  <strong style={{ color: "#287a43", fontSize: "1rem" }}>{formatearMoneda(item.honorario)}</strong>
                </div>
                {item.estado === "Pagado" && item.fechaLiquidacion !== "—" && (
                  <div style={{ ...estilos.filaMovil, fontSize: "0.8rem" }}>
                    <span style={estilos.etiquetaMovil}>Fecha de liquidación</span>
                    <span style={estilos.valorMovil}>{item.fechaLiquidacion}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      <style>{`
        @media (max-width: 760px) {
          .doctor-honorarios-tabla { display: none !important; }
          .doctor-honorarios-movil { display: flex !important; }
        }
      `}</style>
    </div>
  );
};

export default DoctorHonorariosManager;

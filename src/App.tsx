import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";

const API_BASE = (
  import.meta.env.VITE_API_URL || "https://biotrack-v-backend.onrender.com"
).replace(/\/+$/, "");

interface UsuarioSession {
  id: number;
  nombre: string;
  email: string;
  id_rol: number;
}

interface InsumoItem {
  id_insumo: number;
  codigo_insumo: string;
  nombre_insumo: string;
  categoria: string;
  requiere_cadena_frio: boolean;
  stock_minimo: number;
}

interface LoteItem {
  id_lote: number;
  id_insumo: number;
  id_equipo: number | null;
  codigo_lote: string;
  fecha_vencimiento: string;
  cantidad_inicial: number;
  cantidad_actual: number;
  estado: string;
}

interface EquipoItem {
  id_equipo: number;
  codigo_equipo: string;
  nombre_equipo: string;
  ubicacion: string;
  temp_min: number;
  temp_max: number;
  estado_operativo: string;
}

interface AuditoriaItem {
  id_log: number;
  id_usuario: number | null;
  accion: string;
  entidad_afectada: string;
  id_registro_afectado: number | null;
  detalle: string;
  ip_origen: string | null;
  fecha_evento: string;
}

type TabKey = "fefo" | "temperaturas" | "cuarentena" | "auditoria";

const ROL_LABELS: Record<number, string> = {
  1: "ADMIN_QF (Químico Farmacéutico)",
  2: "OPERADOR_TENS (Operador Clínico)",
  3: "AUDITOR (Solo Lectura)",
};

export default function App() {
  const [token, setToken] = useState<string>(
    () => sessionStorage.getItem("biotrack_token") || ""
  );
  const [usuario, setUsuario] = useState<UsuarioSession | null>(() => {
    const raw = sessionStorage.getItem("biotrack_usuario");
    return raw ? (JSON.parse(raw) as UsuarioSession) : null;
  });

  // Login form
  const [email, setEmail] = useState("qf.valdes@cesfamsanantonio.cl");
  const [password, setPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // App state
  const [activeTab, setActiveTab] = useState<TabKey>("fefo");
  const [insumos, setInsumos] = useState<InsumoItem[]>([]);
  const [lotes, setLotes] = useState<LoteItem[]>([]);
  const [equipos, setEquipos] = useState<EquipoItem[]>([]);
  const [auditoria, setAuditoria] = useState<AuditoriaItem[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [banner, setBanner] = useState<{
    tipo: "ok" | "alerta" | "error";
    texto: string;
  } | null>(null);

  // Despacho FEFO form
  const [idInsumoDespacho, setIdInsumoDespacho] = useState<number>(1);
  const [cantidadDespacho, setCantidadDespacho] = useState<number>(5);
  const [obsDespacho, setObsDespacho] = useState(
    "Despacho clínico bajo regla FEFO"
  );

  // Nuevo lote form
  const [idInsumoLote, setIdInsumoLote] = useState<number>(1);
  const [idEquipoLote, setIdEquipoLote] = useState<number>(1);
  const [codigoLote, setCodigoLote] = useState("");
  const [fechaVencimiento, setFechaVencimiento] = useState("2027-06-30");
  const [cantidadInicial, setCantidadInicial] = useState<number>(20);

  // Temperatura form
  const [idEquipoTemp, setIdEquipoTemp] = useState<number>(1);
  const [temperaturaC, setTemperaturaC] = useState<string>("4.5");
  const [obsTemp, setObsTemp] = useState("Control rutinario de cadena de frío");

  // Cuarentena form
  const [idLoteCuarentena, setIdLoteCuarentena] = useState<number>(1);
  const [accionCuarentena, setAccionCuarentena] = useState<"LIBERAR" | "MERMA">(
    "LIBERAR"
  );
  const [obsCuarentena, setObsCuarentena] = useState(
    "Verificación térmica concluida por QF"
  );

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem("biotrack_token");
    sessionStorage.removeItem("biotrack_usuario");
    setToken("");
    setUsuario(null);
    setBanner(null);
  }, []);

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      if (init?.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      const res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
      });

      if (res.status === 401 && path !== "/api/auth/login") {
        handleLogout();
        throw new Error("Sesión expirada o no autorizada.");
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.detail === "string"
            ? data.detail
            : data?.error || `Error HTTP ${res.status}`;
        throw new Error(msg);
      }
      return data;
    },
    [token, handleLogout]
  );

  const cargarDatos = useCallback(
    async (filtroTexto?: string) => {
      if (!token) return;
      try {
        const query =
          filtroTexto && filtroTexto.trim()
            ? `?q=${encodeURIComponent(filtroTexto.trim())}`
            : "";
        const [insData, lotesData, eqData, audData] = await Promise.all([
          apiFetch(`/api/insumos${query}`),
          apiFetch("/api/lotes"),
          apiFetch("/api/equipos"),
          apiFetch("/api/auditoria?limit=40"),
        ]);

        setInsumos(insData);
        setLotes(lotesData);
        setEquipos(eqData);
        setAuditoria(audData);

        if (insData.length > 0) {
          setIdInsumoDespacho((prev) =>
            insData.some((i: InsumoItem) => i.id_insumo === prev)
              ? prev
              : insData[0].id_insumo
          );
          setIdInsumoLote((prev) =>
            insData.some((i: InsumoItem) => i.id_insumo === prev)
              ? prev
              : insData[0].id_insumo
          );
        }
        if (eqData.length > 0) {
          setIdEquipoTemp((prev) =>
            eqData.some((e: EquipoItem) => e.id_equipo === prev)
              ? prev
              : eqData[0].id_equipo
          );
          setIdEquipoLote((prev) =>
            eqData.some((e: EquipoItem) => e.id_equipo === prev)
              ? prev
              : eqData[0].id_equipo
          );
        }
        const enCuarentena = lotesData.filter(
          (l: LoteItem) => l.estado === "CUARENTENA"
        );
        if (enCuarentena.length > 0) {
          setIdLoteCuarentena(enCuarentena[0].id_lote);
        } else if (lotesData.length > 0) {
          setIdLoteCuarentena(lotesData[0].id_lote);
        }
      } catch (err) {
        setBanner({
          tipo: "error",
          texto:
            err instanceof Error
              ? err.message
              : "No fue posible cargar datos desde la API.",
        });
      }
    },
    [token, apiFetch]
  );

  useEffect(() => {
    if (token) {
      cargarDatos();
    }
  }, [token, cargarDatos]);

  async function onLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setBanner(null);
    try {
      const data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      sessionStorage.setItem("biotrack_token", data.access_token);
      sessionStorage.setItem("biotrack_usuario", JSON.stringify(data.usuario));
      setToken(data.access_token);
      setUsuario(data.usuario);
      setPassword("");
      setBanner({
        tipo: "ok",
        texto: `Sesión iniciada como ${data.usuario.nombre}.`,
      });
    } catch (err) {
      setBanner({
        tipo: "error",
        texto:
          err instanceof Error ? err.message : "Error al iniciar sesión.",
      });
    } finally {
      setAuthLoading(false);
    }
  }

  async function onDespachoFefo(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await apiFetch("/api/lotes/despacho", {
        method: "POST",
        body: JSON.stringify({
          id_insumo: Number(idInsumoDespacho),
          cantidad: Number(cantidadDespacho),
          observacion: obsDespacho,
        }),
      });
      setBanner({
        tipo: "ok",
        texto: `${res.mensaje} — Lote: ${res.lote_seleccionado} (vence ${res.fecha_vencimiento}), stock restante: ${res.stock_restante}.`,
      });
      await cargarDatos(busqueda);
    } catch (err) {
      setBanner({
        tipo: "error",
        texto: err instanceof Error ? err.message : "Error en despacho FEFO.",
      });
    }
  }

  async function onCrearLote(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      const creado = await apiFetch("/api/lotes", {
        method: "POST",
        body: JSON.stringify({
          id_insumo: Number(idInsumoLote),
          id_equipo: idEquipoLote ? Number(idEquipoLote) : null,
          codigo_lote: codigoLote.trim(),
          fecha_vencimiento: fechaVencimiento,
          cantidad_inicial: Number(cantidadInicial),
        }),
      });
      setCodigoLote("");
      setBanner({
        tipo: "ok",
        texto: `Lote ${creado.codigo_lote} registrado con ${creado.cantidad_actual} unidades.`,
      });
      await cargarDatos(busqueda);
    } catch (err) {
      setBanner({
        tipo: "error",
        texto: err instanceof Error ? err.message : "Error al ingresar lote.",
      });
    }
  }

  async function onRegistrarTemperatura(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      const tempNum = Number(temperaturaC);
      const res = await apiFetch("/api/temperaturas", {
        method: "POST",
        body: JSON.stringify({
          id_equipo: Number(idEquipoTemp),
          temperatura_c: tempNum,
          observacion: obsTemp,
        }),
      });
      setBanner({
        tipo: res.es_excursion ? "alerta" : "ok",
        texto: res.mensaje,
      });
      await cargarDatos(busqueda);
    } catch (err) {
      setBanner({
        tipo: "error",
        texto:
          err instanceof Error
            ? err.message
            : "Error al registrar temperatura.",
      });
    }
  }

  async function onGestionarCuarentena(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      const res = await apiFetch("/api/lotes/liberar", {
        method: "POST",
        body: JSON.stringify({
          id_lote: Number(idLoteCuarentena),
          accion: accionCuarentena,
          observacion: obsCuarentena,
        }),
      });
      setBanner({
        tipo: "ok",
        texto: res.mensaje,
      });
      await cargarDatos(busqueda);
    } catch (err) {
      setBanner({
        tipo: "error",
        texto:
          err instanceof Error
            ? err.message
            : "Error al gestionar cuarentena.",
      });
    }
  }

  const nombreInsumo = (id: number) =>
    insumos.find((i) => i.id_insumo === id)?.nombre_insumo || `Insumo #${id}`;

  const codigoEquipo = (id: number | null) => {
    if (!id) return "Sin equipo";
    return equipos.find((e) => e.id_equipo === id)?.codigo_equipo || `#${id}`;
  };

  if (!token || !usuario) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="mb-6">
            <span className="inline-block text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded bg-teal-500/15 text-teal-300 border border-teal-500/30">
              CESFAM · Provincia de San Antonio
            </span>
            <h1 className="text-2xl font-bold text-white mt-3">BioTrack V</h1>
            <p className="text-sm text-slate-400 mt-1">
              Gestión FEFO, cadena de frío y trazabilidad clínica segura.
            </p>
          </div>

          {banner && (
            <div
              className={`mb-4 p-3 rounded-lg text-sm border ${
                banner.tipo === "error"
                  ? "bg-rose-950/70 border-rose-700 text-rose-200"
                  : "bg-teal-950/70 border-teal-700 text-teal-200"
              }`}
            >
              {banner.texto}
            </div>
          )}

          <form onSubmit={onLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Correo institucional
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-teal-400"
                placeholder="usuario@cesfamsanantonio.cl"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-teal-400"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {authLoading ? "Verificando..." : "Iniciar sesión"}
            </button>
          </form>

          <p className="text-xs text-slate-500 mt-5">
            API conectada: <span className="text-slate-400">{API_BASE}</span>
          </p>
        </div>
      </div>
    );
  }

  const lotesDisponibles = lotes.filter((l) => l.estado === "DISPONIBLE").length;
  const lotesCuarentena = lotes.filter((l) => l.estado === "CUARENTENA").length;
  const equiposAlerta = equipos.filter(
    (e) => e.estado_operativo !== "NORMAL"
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/90 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-white">BioTrack V</span>
              <span className="text-xs px-2 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-500/30">
                {ROL_LABELS[usuario.id_rol] || `Rol #${usuario.id_rol}`}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {usuario.nombre} · {usuario.email}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => cargarDatos(busqueda)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Actualizar
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-800 text-xs font-medium text-rose-200 cursor-pointer"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {banner && (
          <div
            className={`p-3.5 rounded-xl text-sm border flex items-center justify-between gap-3 ${
              banner.tipo === "error"
                ? "bg-rose-950/80 border-rose-700 text-rose-200"
                : banner.tipo === "alerta"
                ? "bg-amber-950/80 border-amber-600 text-amber-200"
                : "bg-teal-950/80 border-teal-700 text-teal-200"
            }`}
          >
            <span>{banner.texto}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Indicadores rápidos */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-400">Lotes disponibles (FEFO)</p>
            <p className="text-2xl font-bold text-teal-400 mt-1">
              {lotesDisponibles}
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-400">Lotes en cuarentena</p>
            <p className="text-2xl font-bold text-amber-400 mt-1">
              {lotesCuarentena}
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-400">Equipos con alerta térmica</p>
            <p className="text-2xl font-bold text-rose-400 mt-1">
              {equiposAlerta}
            </p>
          </div>
        </section>

        {/* Navegación de módulos */}
        <nav className="flex flex-wrap gap-2">
          {(
            [
              ["fefo", "Inventario y Despacho FEFO"],
              ["temperaturas", "Cadena de Frío"],
              ["cuarentena", "Cuarentena y Mermas"],
              ["auditoria", "Auditoría Inmutable"],
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === key
                  ? "bg-teal-500 text-slate-950 font-semibold"
                  : "bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {activeTab === "fefo" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-6">
              <form
                onSubmit={onDespachoFefo}
                className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-white">
                  Despacho bajo regla FEFO
                </h2>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Insumo
                  </label>
                  <select
                    value={idInsumoDespacho}
                    onChange={(e) => setIdInsumoDespacho(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  >
                    {insumos.map((i) => (
                      <option key={i.id_insumo} value={i.id_insumo}>
                        {i.codigo_insumo} — {i.nombre_insumo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={cantidadDespacho}
                    onChange={(e) => setCantidadDespacho(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Observación
                  </label>
                  <input
                    type="text"
                    value={obsDespacho}
                    onChange={(e) => setObsDespacho(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  Ejecutar despacho FEFO
                </button>
              </form>

              <form
                onSubmit={onCrearLote}
                className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
              >
                <h2 className="text-base font-semibold text-white">
                  Ingresar nuevo lote
                </h2>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Insumo
                  </label>
                  <select
                    value={idInsumoLote}
                    onChange={(e) => setIdInsumoLote(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  >
                    {insumos.map((i) => (
                      <option key={i.id_insumo} value={i.id_insumo}>
                        {i.codigo_insumo} — {i.nombre_insumo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Equipo refrigerante
                  </label>
                  <select
                    value={idEquipoLote}
                    onChange={(e) => setIdEquipoLote(Number(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  >
                    {equipos.map((eq) => (
                      <option key={eq.id_equipo} value={eq.id_equipo}>
                        {eq.codigo_equipo} — {eq.nombre_equipo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Código de lote
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    value={codigoLote}
                    onChange={(e) => setCodigoLote(e.target.value)}
                    placeholder="Ej. LOTE-VAC-2026X"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Vencimiento
                    </label>
                    <input
                      type="date"
                      required
                      value={fechaVencimiento}
                      onChange={(e) => setFechaVencimiento(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Cantidad
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={cantidadInicial}
                      onChange={(e) => setCantidadInicial(Number(e.target.value))}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-sm cursor-pointer"
                >
                  Guardar lote
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-base font-semibold text-white">
                    Lotes ordenados por vencimiento (FEFO)
                  </h2>
                  <span className="text-xs text-slate-400">
                    {lotes.length} registros
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Lote</th>
                        <th className="py-2 pr-3">Insumo</th>
                        <th className="py-2 pr-3">Equipo</th>
                        <th className="py-2 pr-3">Vence</th>
                        <th className="py-2 pr-3">Stock</th>
                        <th className="py-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {lotes.map((l) => (
                        <tr key={l.id_lote}>
                          <td className="py-2.5 pr-3 font-medium text-white">
                            {l.codigo_lote}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {nombreInsumo(l.id_insumo)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-400">
                            {codigoEquipo(l.id_equipo)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {l.fecha_vencimiento}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-200">
                            {l.cantidad_actual} / {l.cantidad_inicial}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded font-medium ${
                                l.estado === "DISPONIBLE"
                                  ? "bg-teal-500/15 text-teal-300"
                                  : l.estado === "CUARENTENA"
                                  ? "bg-amber-500/15 text-amber-300"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {l.estado}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-base font-semibold text-white">
                    Catálogo de insumos críticos
                  </h2>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar código o nombre..."
                      className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => cargarDatos(busqueda)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs cursor-pointer"
                    >
                      Filtrar
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3">Código</th>
                        <th className="py-2 pr-3">Insumo</th>
                        <th className="py-2 pr-3">Categoría</th>
                        <th className="py-2 pr-3">Frío</th>
                        <th className="py-2">Stock mín.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {insumos.map((i) => (
                        <tr key={i.id_insumo}>
                          <td className="py-2.5 pr-3 font-medium text-teal-300">
                            {i.codigo_insumo}
                          </td>
                          <td className="py-2.5 pr-3 text-white">
                            {i.nombre_insumo}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-400">
                            {i.categoria}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {i.requiere_cadena_frio ? "Sí" : "No"}
                          </td>
                          <td className="py-2.5 text-slate-300">
                            {i.stock_minimo}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "temperaturas" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={onRegistrarTemperatura}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-semibold text-white">
                Registrar lectura térmica
              </h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Equipo de refrigeración
                </label>
                <select
                  value={idEquipoTemp}
                  onChange={(e) => setIdEquipoTemp(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                >
                  {equipos.map((eq) => (
                    <option key={eq.id_equipo} value={eq.id_equipo}>
                      {eq.codigo_equipo} ({eq.temp_min}°C a {eq.temp_max}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Temperatura (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={-50}
                  max={60}
                  required
                  value={temperaturaC}
                  onChange={(e) => setTemperaturaC(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Observación
                </label>
                <input
                  type="text"
                  value={obsTemp}
                  onChange={(e) => setObsTemp(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Registrar lectura
              </button>
            </form>

            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-white mb-3">
                Equipos refrigerantes monitoreados
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {equipos.map((eq) => (
                  <div
                    key={eq.id_equipo}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {eq.codigo_equipo} — {eq.nombre_equipo}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          eq.estado_operativo === "NORMAL"
                            ? "bg-teal-500/15 text-teal-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {eq.estado_operativo}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{eq.ubicacion}</p>
                    <p className="text-xs text-slate-300">
                      Rango normativo: {eq.temp_min} °C a {eq.temp_max} °C
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "cuarentena" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={onGestionarCuarentena}
              className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-semibold text-white">
                Resolución de cuarentena (ADMIN_QF)
              </h2>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Lote en cuarentena
                </label>
                <select
                  value={idLoteCuarentena}
                  onChange={(e) => setIdLoteCuarentena(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                >
                  {lotes
                    .filter((l) => l.estado === "CUARENTENA")
                    .map((l) => (
                      <option key={l.id_lote} value={l.id_lote}>
                        #{l.id_lote} · {l.codigo_lote} ({nombreInsumo(l.id_insumo)})
                      </option>
                    ))}
                  {lotes.filter((l) => l.estado === "CUARENTENA").length ===
                    0 && (
                    <option value={0}>No hay lotes en CUARENTENA</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Acción
                </label>
                <select
                  value={accionCuarentena}
                  onChange={(e) =>
                    setAccionCuarentena(e.target.value as "LIBERAR" | "MERMA")
                  }
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                >
                  <option value="LIBERAR">LIBERAR (volver a DISPONIBLE)</option>
                  <option value="MERMA">MERMA (dar de baja)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Observación / Dictamen (mín. 5 caracteres)
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={obsCuarentena}
                  onChange={(e) => setObsCuarentena(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Aplicar resolución QF
              </button>
            </form>

            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-white mb-3">
                Lotes actualmente en cuarentena
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Lote</th>
                      <th className="py-2 pr-3">Insumo</th>
                      <th className="py-2 pr-3">Stock</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {lotes
                      .filter((l) => l.estado === "CUARENTENA")
                      .map((l) => (
                        <tr key={l.id_lote}>
                          <td className="py-2.5 pr-3 text-slate-400">
                            {l.id_lote}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-white">
                            {l.codigo_lote}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">
                            {nombreInsumo(l.id_insumo)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-200">
                            {l.cantidad_actual}
                          </td>
                          <td className="py-2.5">
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-medium">
                              {l.estado}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === "auditoria" && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h2 className="text-base font-semibold text-white mb-3">
              Bitácora de auditoría (ISO/IEC 27001)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Acción</th>
                    <th className="py-2 pr-3">Entidad</th>
                    <th className="py-2 pr-3">Detalle</th>
                    <th className="py-2 pr-3">IP</th>
                    <th className="py-2">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {auditoria.map((log) => (
                    <tr key={log.id_log}>
                      <td className="py-2.5 pr-3 text-slate-400">
                        {log.id_log}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-teal-300">
                        {log.accion}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">
                        {log.entidad_afectada}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200">
                        {log.detalle}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-400">
                        {log.ip_origen || "—"}
                      </td>
                      <td className="py-2.5 text-slate-400">
                        {log.fecha_evento}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
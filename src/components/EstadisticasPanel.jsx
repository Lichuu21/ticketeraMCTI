import React, { useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, AreaChart, Area, Cell
} from 'recharts';
import * as XLSX from 'xlsx';
import { ARG_TIMEZONE, formatFechaCorta } from '../utils/date';
import EstadisticasModal from './EstadisticasModal';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const PALETA_LIGHT = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#f97316'];
const PALETA_DARK = ['#6366f1', '#22d3ee', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#f472b6', '#fb923c'];

const getVisualTheme = (themeMode) => {
  const isLight = themeMode === 'light';
  const isBlue = themeMode === 'blue';
  const isWallpaper = themeMode === 'wallpaper';

  if (isLight) {
    return {
      isLight: true,
      cardBg: 'rgba(255, 255, 255, 0.82)',
      cardBorder: 'rgba(226, 232, 240, 0.9)',
      titleColor: '#0f172a',
      subColor: '#64748b',
      gridColor: 'rgba(226, 232, 240, 0.7)',
      axisColor: '#64748b',
      tooltipBg: '#ffffff',
      tooltipBorder: 'rgba(226, 232, 240, 0.9)',
      tooltipText: '#0f172a',
      palette: PALETA_LIGHT,
      accentNuevos: '#4f46e5',
      accentResueltos: '#10b981',
      accentEnProceso: '#0891b2',
      accentUrgentes: '#e11d48',
    };
  }

  if (isBlue) {
    return {
      isLight: false,
      cardBg: 'rgba(15, 23, 42, 0.45)',
      cardBorder: 'rgba(56, 189, 248, 0.15)',
      titleColor: '#e2e8f0',
      subColor: '#94a3b8',
      gridColor: 'rgba(30, 41, 59, 0.5)',
      axisColor: '#94a3b8',
      tooltipBg: 'rgba(15, 23, 42, 0.95)',
      tooltipBorder: 'rgba(56, 189, 248, 0.3)',
      tooltipText: '#ffffff',
      palette: PALETA_DARK,
      accentNuevos: '#6366f1',
      accentResueltos: '#34d399',
      accentEnProceso: '#38bdf8',
      accentUrgentes: '#f87171',
    };
  }

  if (isWallpaper) {
    return {
      isLight: false,
      cardBg: 'rgba(0, 0, 0, 0.45)',
      cardBorder: 'rgba(255, 255, 255, 0.08)',
      titleColor: 'rgba(255, 255, 255, 0.95)',
      subColor: 'rgba(255, 255, 255, 0.55)',
      gridColor: 'rgba(255, 255, 255, 0.05)',
      axisColor: 'rgba(255, 255, 255, 0.4)',
      tooltipBg: 'rgba(15, 15, 25, 0.95)',
      tooltipBorder: 'rgba(255, 255, 255, 0.15)',
      tooltipText: '#ffffff',
      palette: PALETA_DARK,
      accentNuevos: '#818cf8',
      accentResueltos: '#34d399',
      accentEnProceso: '#22d3ee',
      accentUrgentes: '#f87171',
    };
  }

  return {
    isLight: false,
    cardBg: 'rgba(30, 41, 59, 0.4)',
    cardBorder: 'rgba(255, 255, 255, 0.06)',
    titleColor: '#f1f5f9',
    subColor: '#94a3b8',
    gridColor: 'rgba(255, 255, 255, 0.05)',
    axisColor: '#94a3b8',
    tooltipBg: 'rgba(15, 23, 42, 0.95)',
    tooltipBorder: 'rgba(255, 255, 255, 0.1)',
    tooltipText: '#ffffff',
    palette: PALETA_DARK,
    accentNuevos: '#6366f1',
    accentResueltos: '#10b981',
    accentEnProceso: '#06b6d4',
    accentUrgentes: '#ef4444',
  };
};

// Genera las semanas (Lunes a Domingo) de un año dado
function getWeeksOfYear(year) {
  const weeks = [];
  const jan1 = new Date(year, 0, 1);
  const dayOfWeek = jan1.getDay(); // 0=Dom, 1=Lun
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  let current = new Date(year, 0, 1 + diffToMon);
  current.setHours(0, 0, 0, 0);

  let idx = 1;
  while (current.getFullYear() <= year) {
    const start = new Date(current);
    const end = new Date(current);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    if (start.getFullYear() > year) break;

    const fmt = (d) => `${String(d.getDate()).padStart(2, '0')} ${MESES[d.getMonth()]}`;
    weeks.push({
      index: idx,
      label: `Sem ${idx} (${fmt(start)} - ${fmt(end)})`,
      shortLabel: `${fmt(start)} - ${fmt(end)}`,
      start,
      end,
    });
    current.setDate(current.getDate() + 7);
    idx += 1;
  }
  return weeks;
}

function findWeekIndexForDate(weeks, date) {
  const ts = date.getTime();
  const found = weeks.find(w => ts >= w.start.getTime() && ts <= w.end.getTime());
  return found ? found.index : (weeks[0]?.index || 1);
}

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const TooltipCustom = ({ active, payload, label, theme }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: theme.tooltipBg,
      border: `1px solid ${theme.tooltipBorder}`,
      borderRadius: 12,
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
      backdropFilter: 'blur(12px)',
      textShadow: 'none',
      padding: '10px 14px'
    }}>
      {label && <p style={{ color: theme.subColor, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ fontSize: 12, fontWeight: 700, color: p.color, margin: '2px 0' }}>
          {p.name}: <span style={{ color: theme.tooltipText }}>{p.value}</span>
        </p>
      ))}
    </div>
  );
};

const Icon = ({ d, size = 18, stroke = 'currentColor', fill = 'none' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const KPI_ICONS = {
  tickets: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  urgent: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  process: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
};

const ICONS = {
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  trend: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6',
  building: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  star: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
  users: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  layers: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  tag: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
  expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
};

const StatCard = ({ icon, label, value, sub, accent, theme, onClick }) => {
  return (
    <div
      onClick={onClick}
      className="hover:scale-[1.03] hover:shadow-lg transition-all duration-300 cursor-pointer group"
      style={{ borderRadius: 20, transform: 'translateZ(0)', willChange: 'transform' }}
      title="Click para ver el detalle completo"
    >
      <div style={{
        background: `linear-gradient(135deg, ${accent}18, ${accent}05), ${theme.cardBg}`,
        border: `1.5px solid ${accent}30`,
        borderRadius: 20,
        padding: '20px 22px',
        position: 'relative',
        overflow: 'hidden',
        backdropFilter: 'blur(16px)',
        boxShadow: theme.isLight ? '0 8px 24px rgba(0,0,0,0.03)' : 'none',
        height: '100%',
        width: '100%'
      }} className="print-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 2 }}>
          <div className="min-w-0 pr-2">
            <p style={{ color: theme.subColor, fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6 }}>{label}</p>
            <p style={{ color: theme.titleColor, fontSize: 34, fontWeight: 900, lineHeight: 1 }}>{value}</p>
            {sub && <p style={{ color: theme.subColor, fontSize: 11, marginTop: 6, fontWeight: 500 }} className="truncate">{sub}</p>}
          </div>
          <div style={{ color: accent, opacity: 0.9, marginTop: 2 }} className="flex flex-col items-end gap-1.5">
            <Icon d={KPI_ICONS[icon]} size={24} stroke={accent} />
            <span className="opacity-0 group-hover:opacity-70 transition-opacity text-[10px] font-bold" style={{ color: theme.subColor }}>
              Ver ↗
            </span>
          </div>
        </div>
        <div style={{ position: 'absolute', bottom: -20, right: -20, width: 80, height: 80, borderRadius: '50%', background: `${accent}08`, zIndex: 1, pointerEvents: 'none' }} />
      </div>
    </div>
  );
};

const SectionCard = ({ title, icon, children, theme, onClick, badge }) => {
  return (
    <div
      onClick={onClick}
      style={{
        background: theme.cardBg,
        border: `1px solid ${theme.cardBorder}`,
        borderRadius: 24,
        padding: '22px 24px',
        boxShadow: theme.isLight ? '0 10px 30px rgba(0, 0, 0, 0.02)' : 'none',
        backdropFilter: 'blur(16px)',
        transition: 'all 0.25s ease',
      }}
      className={`print-card print:backdrop-blur-none ${onClick ? 'cursor-pointer hover:shadow-lg hover:scale-[1.005] group' : ''}`}
      title={onClick ? 'Click para ver la estadística completa' : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 18 }}>
        <h2 style={{
          color: theme.titleColor,
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          textTransform: 'uppercase',
          fontSize: '11px',
          letterSpacing: '0.08em'
        }}>
          <span style={{ color: theme.subColor, opacity: 0.8 }}><Icon d={icon} size={15} stroke="currentColor" /></span>
          {title}
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span
              style={{
                background: theme.isLight ? 'rgba(79, 70, 229, 0.08)' : 'rgba(255, 255, 255, 0.08)',
                color: theme.accentNuevos,
                fontSize: 10,
                fontWeight: 700,
              }}
              className="px-2.5 py-0.5 rounded-full"
            >
              {badge}
            </span>
          )}
          {onClick && (
            <span
              style={{ color: theme.subColor }}
              className="opacity-50 group-hover:opacity-100 transition-opacity"
            >
              <Icon d={ICONS.expand} size={13} stroke="currentColor" />
            </span>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};

export default function EstadisticasPanel({ tickets = [], themeMode = 'dark', user }) {
  const hoy = new Date();
  const anioActual = hoy.getFullYear();

  const [tipoPeriodo, setTipoPeriodo] = useState('anual'); // 'semanal' | 'mensual' | 'anual'
  const [anioSeleccionado, setAnioSeleccionado] = useState(anioActual.toString());
  const [mesSeleccionado, setMesSeleccionado] = useState(String(hoy.getMonth()));
  const [semanaSeleccionada, setSemanaSeleccionada] = useState(() => {
    const weeks = getWeeksOfYear(anioActual);
    return String(findWeekIndexForDate(weeks, hoy));
  });
  const [areaSeleccionada, setAreaSeleccionada] = useState('todas');
  const [dependenciaSeleccionada, setDependenciaSeleccionada] = useState('todas');
  const [modalState, setModalState] = useState(null);

  const visualTheme = getVisualTheme(themeMode);
  const isJefe = user?.rol?.toLowerCase() === 'jefe de departamento';

  const ticketsValidos = useMemo(
    () => tickets.filter(t => t.prioridad !== 'Nota'),
    [tickets]
  );

  const aniosDisponibles = useMemo(() => {
    const anios = new Set(ticketsValidos.map(t => new Date(t.fecha_creacion).getFullYear()).filter(y => !isNaN(y)));
    anios.add(anioActual);
    return Array.from(anios).sort((a, b) => b - a).map(String);
  }, [ticketsValidos, anioActual]);

  const semanasDelAnio = useMemo(
    () => getWeeksOfYear(parseInt(anioSeleccionado)),
    [anioSeleccionado]
  );

  const semanaActiva = useMemo(() => {
    const idx = parseInt(semanaSeleccionada);
    return semanasDelAnio.find(w => w.index === idx) || semanasDelAnio[0];
  }, [semanasDelAnio, semanaSeleccionada]);

  // Áreas disponibles dinámicamente desde los tickets
  const areasDisponibles = useMemo(() => {
    const set = new Set();
    ticketsValidos.forEach(t => {
      const a = t.area?.trim();
      if (a) set.add(a);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [ticketsValidos]);

  // Dependencias / Secciones disponibles (deduplicadas case-insensitive)
  const dependenciasDisponibles = useMemo(() => {
    const map = new Map();
    ticketsValidos.forEach(t => {
      const raw = t.seccion_solicitante?.trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      if (!map.has(key)) map.set(key, raw);
    });
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [ticketsValidos]);

  const handleAnioChange = (nuevoAnio) => {
    setAnioSeleccionado(nuevoAnio);
    const weeks = getWeeksOfYear(parseInt(nuevoAnio));
    if (parseInt(nuevoAnio) === anioActual) {
      setSemanaSeleccionada(String(findWeekIndexForDate(weeks, hoy)));
    } else {
      setSemanaSeleccionada('1');
    }
  };

  // Tickets filtrados por período + área + dependencia
  const ticketsFiltrados = useMemo(() => {
    const anio = parseInt(anioSeleccionado);
    const mes = parseInt(mesSeleccionado);

    return ticketsValidos.filter(t => {
      const d = new Date(t.fecha_creacion);
      if (isNaN(d.getTime())) return false;

      if (tipoPeriodo === 'anual') {
        if (d.getFullYear() !== anio) return false;
      } else if (tipoPeriodo === 'mensual') {
        if (d.getFullYear() !== anio || d.getMonth() !== mes) return false;
      } else if (tipoPeriodo === 'semanal' && semanaActiva) {
        const ts = d.getTime();
        if (ts < semanaActiva.start.getTime() || ts > semanaActiva.end.getTime()) return false;
      }

      if (areaSeleccionada !== 'todas') {
        if ((t.area?.trim() || '') !== areaSeleccionada) return false;
      }

      if (dependenciaSeleccionada !== 'todas') {
        if ((t.seccion_solicitante?.trim().toLowerCase() || '') !== dependenciaSeleccionada) return false;
      }

      return true;
    });
  }, [ticketsValidos, tipoPeriodo, anioSeleccionado, mesSeleccionado, semanaActiva, areaSeleccionada, dependenciaSeleccionada]);

  // Label legible del período
  const periodoLabel = useMemo(() => {
    if (tipoPeriodo === 'anual') return `Año ${anioSeleccionado}`;
    if (tipoPeriodo === 'mensual') return `${MESES[parseInt(mesSeleccionado)]} ${anioSeleccionado}`;
    if (tipoPeriodo === 'semanal' && semanaActiva) return `${semanaActiva.label} · ${anioSeleccionado}`;
    return anioSeleccionado;
  }, [tipoPeriodo, anioSeleccionado, mesSeleccionado, semanaActiva]);

  const dependenciaLabel = useMemo(() => {
    if (dependenciaSeleccionada === 'todas') return 'Todas';
    return dependenciasDisponibles.find(d => d.key === dependenciaSeleccionada)?.label || dependenciaSeleccionada;
  }, [dependenciaSeleccionada, dependenciasDisponibles]);

  const hayFiltrosExtra = areaSeleccionada !== 'todas' || dependenciaSeleccionada !== 'todas';

  // KPIs
  const totalTickets = ticketsFiltrados.length;
  const resueltosList = useMemo(() => ticketsFiltrados.filter(t => t.estado === 'Resuelto'), [ticketsFiltrados]);
  const urgentesList = useMemo(() => ticketsFiltrados.filter(t => t.prioridad === 'Urgente'), [ticketsFiltrados]);
  const enProcesoList = useMemo(() => ticketsFiltrados.filter(t => t.estado === 'En proceso'), [ticketsFiltrados]);
  const sinAsignarList = useMemo(() => ticketsFiltrados.filter(t => t.estado !== 'Resuelto' && !t.responsable?.trim()), [ticketsFiltrados]);

  const resueltos = resueltosList.length;
  const urgentes = urgentesList.length;
  const enProceso = enProcesoList.length;
  const altaCount = ticketsFiltrados.filter(t => t.prioridad === 'Alta').length;
  const solicitudCount = ticketsFiltrados.filter(t => t.estado === 'Solicitud').length;
  const enEsperaCount = ticketsFiltrados.filter(t => t.estado === 'En espera').length;
  const activosCount = ticketsFiltrados.filter(t => t.estado !== 'Resuelto').length;
  const tasaResolucion = totalTickets ? Math.round((resueltos / totalTickets) * 100) : 0;

  // Flujo principal adaptativo (Anual / Mensual / Semanal)
  const flujoPrincipal = useMemo(() => {
    if (tipoPeriodo === 'anual') {
      return MESES.map((mes, i) => {
        const delMes = ticketsFiltrados.filter(t => new Date(t.fecha_creacion).getMonth() === i);
        return {
          label: mes,
          cantidad: delMes.length,
          resueltos: delMes.filter(t => t.estado === 'Resuelto').length,
        };
      });
    }
    if (tipoPeriodo === 'mensual') {
      const mes = parseInt(mesSeleccionado);
      const anio = parseInt(anioSeleccionado);
      const diasEnMes = new Date(anio, mes + 1, 0).getDate();
      return Array.from({ length: diasEnMes }, (_, i) => {
        const dia = i + 1;
        const delDia = ticketsFiltrados.filter(t => new Date(t.fecha_creacion).getDate() === dia);
        return {
          label: `${dia}`,
          cantidad: delDia.length,
          resueltos: delDia.filter(t => t.estado === 'Resuelto').length,
        };
      });
    }
    // Semanal: Lun (0) .. Dom (6)
    return DIAS_SEMANA.map((diaNom, idx) => {
      const jsDay = idx === 6 ? 0 : idx + 1;
      const delDia = ticketsFiltrados.filter(t => new Date(t.fecha_creacion).getDay() === jsDay);
      return {
        label: diaNom,
        cantidad: delDia.length,
        resueltos: delDia.filter(t => t.estado === 'Resuelto').length,
      };
    });
  }, [ticketsFiltrados, tipoPeriodo, mesSeleccionado, anioSeleccionado]);

  // Promedio diario según período
  const promedioDiario = useMemo(() => {
    let dias = 1;
    if (tipoPeriodo === 'semanal') dias = 7;
    else if (tipoPeriodo === 'mensual') dias = new Date(parseInt(anioSeleccionado), parseInt(mesSeleccionado) + 1, 0).getDate();
    else dias = parseInt(anioSeleccionado) === anioActual ? Math.max(1, Math.ceil((hoy - new Date(anioActual, 0, 1)) / 86400000)) : 365;
    return (totalTickets / dias).toFixed(1);
  }, [totalTickets, tipoPeriodo, anioSeleccionado, mesSeleccionado, anioActual]);

  // Desglose por Área / Categoría (completo)
  const porArea = useMemo(() => {
    const map = {};
    ticketsFiltrados.forEach(t => {
      const area = t.area?.trim() || 'Sin área';
      if (!map[area]) map[area] = { name: area, value: 0, resueltos: 0, enProceso: 0, urgentes: 0 };
      map[area].value += 1;
      if (t.estado === 'Resuelto') map[area].resueltos += 1;
      if (t.estado === 'En proceso') map[area].enProceso += 1;
      if (t.prioridad === 'Urgente') map[area].urgentes += 1;
    });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }, [ticketsFiltrados]);

  // Desglose por Dependencia / Sección (completo, sin slice)
  const porDependencia = useMemo(() => {
    const map = {};
    ticketsFiltrados.forEach(t => {
      const raw = t.seccion_solicitante?.trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      if (!map[key]) map[key] = { name: raw, value: 0, resueltos: 0, enProceso: 0, urgentes: 0 };
      map[key].value += 1;
      if (t.estado === 'Resuelto') map[key].resueltos += 1;
      if (t.estado === 'En proceso') map[key].enProceso += 1;
      if (t.prioridad === 'Urgente') map[key].urgentes += 1;
    });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }, [ticketsFiltrados]);

  // Estadísticas completas por Agente (sin límite de 7!)
  const estadisticasAgentes = useMemo(() => {
    const map = {};
    ticketsFiltrados.forEach(t => {
      if (!t.responsable) return;
      const resps = t.responsable.split(',').map(r => r.trim()).filter(Boolean);
      resps.forEach(r => {
        if (!map[r]) {
          map[r] = {
            name: r,
            shortName: r.split(' ').slice(0, 2).join(' '),
            asignados: 0,
            resueltos: 0,
            enProceso: 0,
            urgentes: 0,
          };
        }
        map[r].asignados += 1;
        if (t.estado === 'Resuelto') map[r].resueltos += 1;
        if (t.estado === 'En proceso') map[r].enProceso += 1;
        if (t.prioridad === 'Urgente') map[r].urgentes += 1;
      });
    });
    return Object.values(map);
  }, [ticketsFiltrados]);

  const topResolutoresTodos = useMemo(
    () => [...estadisticasAgentes].filter(a => a.resueltos > 0).sort((a, b) => b.resueltos - a.resueltos || b.asignados - a.asignados),
    [estadisticasAgentes]
  );

  const porAsignadoTodos = useMemo(
    () => [...estadisticasAgentes].sort((a, b) => b.asignados - a.asignados || b.resueltos - a.resueltos),
    [estadisticasAgentes]
  );

  // Estados y Prioridades
  const porEstado = useMemo(() => {
    const map = {};
    ticketsFiltrados.forEach(t => {
      const est = t.estado || 'Sin estado';
      map[est] = (map[est] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value, pct: totalTickets ? Math.round((value / totalTickets) * 100) : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [ticketsFiltrados, totalTickets]);

  const porPrioridad = useMemo(() => {
    const orden = ['Urgente', 'Alta', 'Media', 'Baja'];
    const map = {};
    ticketsFiltrados.forEach(t => {
      const prio = t.prioridad || 'Media';
      map[prio] = (map[prio] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value, pct: totalTickets ? Math.round((value / totalTickets) * 100) : 0 }))
      .sort((a, b) => {
        const ia = orden.indexOf(a.name);
        const ib = orden.indexOf(b.name);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
  }, [ticketsFiltrados, totalTickets]);

  // ═══════════════════════════════════════════════════════════════
  // EXPORTAR EXCEL (.xlsx)
  // ═══════════════════════════════════════════════════════════════
  const exportarExcel = () => {
    const wb = XLSX.utils.book_new();

    const resumenRows = [
      ['REPORTE ESTADÍSTICO CTI — DIRECCIÓN DE INFORMÁTICA'],
      ['Período', periodoLabel],
      ['Área / Categoría', areaSeleccionada === 'todas' ? 'Todas' : areaSeleccionada],
      ['Dependencia / Sección', dependenciaLabel],
      ['Fecha de emisión', new Date().toLocaleDateString('es-AR', { timeZone: ARG_TIMEZONE })],
      [],
      ['MÉTRICA', 'VALOR'],
      ['Total Solicitudes', totalTickets],
      ['Resueltos', resueltos],
      ['Tasa de Resolución (%)', `${tasaResolucion}%`],
      ['En Proceso', enProceso],
      ['Urgentes', urgentes],
      ['Sin Asignar (activos)', sinAsignarList.length],
      [],
      ['DESGLOSE POR ÁREA', 'TOTAL', 'RESUELTOS', 'EN PROCESO', 'URGENTES'],
      ...porArea.map(a => [a.name, a.value, a.resueltos, a.enProceso, a.urgentes]),
      [],
      ['PEDIDOS POR DEPENDENCIA', 'TOTAL', 'RESUELTOS', 'EN PROCESO', 'URGENTES'],
      ...porDependencia.map(d => [d.name, d.value, d.resueltos, d.enProceso, d.urgentes]),
    ];

    if (!isJefe) {
      resumenRows.push(
        [],
        ['PRODUCTIVIDAD POR AGENTE', 'ASIGNADOS', 'RESUELTOS', 'EN PROCESO', 'URGENTES'],
        ...porAsignadoTodos.map(a => [a.name, a.asignados, a.resueltos, a.enProceso, a.urgentes])
      );
    }

    const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

    const detalleRows = ticketsFiltrados.map(t => ({
      ID: t.id,
      Fecha: formatFechaCorta(t.fecha_creacion),
      Título: t.titulo || '',
      Descripción: t.descripcion || '',
      Área: t.area || '',
      Dependencia: t.seccion_solicitante || '',
      Solicitante: t.solicitante || '',
      Prioridad: t.prioridad || '',
      Estado: t.estado || '',
      Responsable: t.responsable || 'Sin asignar',
    }));
    const wsDetalle = XLSX.utils.json_to_sheet(detalleRows);
    XLSX.utils.book_append_sheet(wb, wsDetalle, 'Detalle Tickets');

    const safeFile = `Reporte_CTI_${tipoPeriodo}_${anioSeleccionado}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `${safeFile}.xlsx`);
  };

  // ═══════════════════════════════════════════════════════════════
  // EXPORTAR PDF — reporte HTML limpio con filtros y detalle
  // ═══════════════════════════════════════════════════════════════
  const exportarPDF = () => {
    const fechaEmision = new Date().toLocaleDateString('es-AR', {
      timeZone: ARG_TIMEZONE, day: '2-digit', month: 'long', year: 'numeric'
    });

    const W = 740, H = 210, PAD = { top: 20, right: 20, bottom: 40, left: 40 };
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;

    const buildAreaChart = (data, xKey, series) => {
      const maxVal = Math.max(...data.flatMap(d => series.map(s => d[s.key] || 0)), 1);
      const xStep = innerW / (data.length - 1 || 1);
      const yScale = v => innerH - (v / maxVal) * innerH;

      const gradients = series.map(s => `
        <linearGradient id="grad_${s.key}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${s.color}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${s.color}" stop-opacity="0"/>
        </linearGradient>`).join('');

      const areas = series.map(s => {
        const pts = data.map((d, i) => `${PAD.left + i * xStep},${PAD.top + yScale(d[s.key] || 0)}`);
        const first = `${PAD.left},${PAD.top + innerH}`;
        const last = `${PAD.left + (data.length - 1) * xStep},${PAD.top + innerH}`;
        return `<path d="M${first} L${pts.join(' L')} L${last} Z" fill="url(#grad_${s.key})" />
                <polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
      }).join('');

      const dots = series.flatMap(s =>
        data.map((d, i) => `<circle cx="${PAD.left + i * xStep}" cy="${PAD.top + yScale(d[s.key] || 0)}" r="3" fill="${s.color}" stroke="white" stroke-width="1.5"/>`)
      ).join('');

      const xLabels = data.map((d, i) => {
        const every = data.length > 20 ? 3 : 1;
        if (i % every !== 0) return '';
        return `<text x="${PAD.left + i * xStep}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#94a3b8" font-weight="600">${d[xKey]}</text>`;
      }).join('');

      const yTicks = [0, 0.25, 0.5, 0.75, 1].map(r => {
        const val = Math.round(maxVal * r);
        const y = PAD.top + innerH - r * innerH;
        return `<line x1="${PAD.left}" y1="${y}" x2="${PAD.left + innerW}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4"/>
                <text x="${PAD.left - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${val}</text>`;
      }).join('');

      const legend = series.map((s, i) =>
        `<circle cx="${PAD.left + i * 110}" cy="${H - 2}" r="5" fill="${s.color}"/>
         <text x="${PAD.left + 10 + i * 110}" y="${H - 2 + 4}" font-size="11" fill="#64748b" font-weight="600">${s.label}</text>`
      ).join('');

      return `<svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs>${gradients}</defs>
        ${yTicks}${areas}${dots}${xLabels}
        <g transform="translate(0, 10)">${legend}</g>
      </svg>`;
    };

    const buildBarChart = (data, xKey, series) => {
      const maxVal = Math.max(...data.flatMap(d => series.map(s => d[s.key] || 0)), 1);
      const groupW = innerW / (data.length || 1);
      const barW = Math.max(4, Math.min(26, groupW / series.length - 4));
      const yScale = v => (v / maxVal) * innerH;

      const bars = data.flatMap((d, i) =>
        series.map((s, j) => {
          const x = PAD.left + i * groupW + j * (barW + 2) + (groupW - series.length * (barW + 2)) / 2;
          const bh = yScale(d[s.key] || 0);
          const y = PAD.top + innerH - bh;
          return `<rect x="${x}" y="${y}" width="${barW}" height="${bh}" fill="${s.color}" rx="3"/>`;
        })
      ).join('');

      const xLabels = data.map((d, i) => {
        const every = data.length > 15 ? 2 : 1;
        if (i % every !== 0) return '';
        return `<text x="${PAD.left + i * groupW + groupW / 2}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#94a3b8" font-weight="600">${d[xKey]}</text>`;
      }).join('');

      const yTicks = [0, 0.25, 0.5, 0.75, 1].map(r => {
        const val = Math.round(maxVal * r);
        const y = PAD.top + innerH - r * innerH;
        return `<line x1="${PAD.left}" y1="${y}" x2="${PAD.left + innerW}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4"/>
                <text x="${PAD.left - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#94a3b8">${val}</text>`;
      }).join('');

      const legend = series.map((s, i) =>
        `<rect x="${PAD.left + i * 110}" y="${H - 8}" width="10" height="10" rx="3" fill="${s.color}"/>
         <text x="${PAD.left + 14 + i * 110}" y="${H - 2 + 4}" font-size="11" fill="#64748b" font-weight="600">${s.label}</text>`
      ).join('');

      return `<svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        ${yTicks}${bars}${xLabels}
        <g transform="translate(0, 10)">${legend}</g>
      </svg>`;
    };

    const mainChartSvg = tipoPeriodo === 'anual'
      ? buildAreaChart(flujoPrincipal, 'label', [
        { key: 'cantidad', label: 'Creados', color: '#065E94' },
        { key: 'resueltos', label: 'Resueltos', color: '#00a2bb' },
      ])
      : buildBarChart(flujoPrincipal, 'label', [
        { key: 'cantidad', label: 'Creados', color: '#065E94' },
        { key: 'resueltos', label: 'Resueltos', color: '#00a2bb' },
      ]);

    const areaRows = porArea.map((a) => {
      const tasa = a.value ? Math.round((a.resueltos / a.value) * 100) : 0;
      return `<tr>
        <td style="color:#1e293b;font-weight:700">${escapeHtml(a.name)}</td>
        <td style="text-align:right;font-weight:800;color:#065E94">${a.value}</td>
        <td style="text-align:right;font-weight:700;color:#10b981">${a.resueltos}</td>
        <td style="text-align:right;color:#64748b">${tasa}%</td>
      </tr>`;
    }).join('');

    const depSlice = porDependencia.slice(0, 15);
    const depRows = depSlice.map((d, i) => {
      const pct = Math.round((d.value / (depSlice[0]?.value || 1)) * 100);
      return `<tr>
        <td style="color:#64748b;font-size:11px">${i + 1}</td>
        <td style="color:#1e293b;font-weight:600">${escapeHtml(d.name)}</td>
        <td><div style="background:#e2e8f0;border-radius:99px;height:8px;width:110px"><div style="background:linear-gradient(90deg,#065E94,#00a2bb);width:${pct}%;height:100%;border-radius:99px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div></td>
        <td style="color:#065E94;font-weight:900;text-align:right">${d.value}</td>
      </tr>`;
    }).join('');

    const medals = ['🥇', '🥈', '🥉'];
    const resolRows = topResolutoresTodos.map((r, i) => {
      const pct = Math.round((r.resueltos / (topResolutoresTodos[0]?.resueltos || 1)) * 100);
      return `<tr>
        <td style="text-align:center;font-size:13px">${i < 3 ? medals[i] : i + 1}</td>
        <td style="color:#1e293b;font-weight:700">${escapeHtml(r.name)}</td>
        <td><div style="background:#e2e8f0;border-radius:99px;height:8px;width:110px"><div style="background:linear-gradient(90deg,#10b981,#065E94);width:${pct}%;height:100%;border-radius:99px;-webkit-print-color-adjust:exact;print-color-adjust:exact"></div></div></td>
        <td style="color:#10b981;font-weight:900;text-align:right">${r.resueltos}</td>
      </tr>`;
    }).join('');

    const maxDetalle = 150;
    const ticketsParaDetalle = ticketsFiltrados.slice(0, maxDetalle);
    const detalleRows = ticketsParaDetalle.map((t) => `
      <tr>
        <td style="white-space:nowrap;color:#64748b">${escapeHtml(formatFechaCorta(t.fecha_creacion))}</td>
        <td style="font-weight:700;color:#1e293b">${escapeHtml(t.titulo)}</td>
        <td>${escapeHtml(t.area || '—')}</td>
        <td>${escapeHtml(t.seccion_solicitante || '—')}</td>
        <td>${escapeHtml(t.prioridad || 'Media')}</td>
        <td style="font-weight:700;color:${t.estado === 'Resuelto' ? '#10b981' : '#065E94'}">${escapeHtml(t.estado)}</td>
        <td>${escapeHtml(t.responsable || 'Sin asignar')}</td>
      </tr>`).join('');

    const chartTitle = tipoPeriodo === 'anual'
      ? `Evolución Mensual de Incidentes — ${anioSeleccionado}`
      : tipoPeriodo === 'mensual'
        ? `Distribución Diaria — ${MESES[parseInt(mesSeleccionado)]} ${anioSeleccionado}`
        : `Distribución Semanal — ${semanaActiva?.shortLabel || ''}`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Reporte CTI — ${escapeHtml(periodoLabel)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Arial', 'Helvetica Neue', sans-serif; background: #f8fafc; color: #1e293b; }
    .page { max-width: 920px; margin: 0 auto; padding: 0 28px 48px; }
    .header-band { background: #00ADC1; border-radius: 0 0 20px 20px; display: flex; align-items: center; min-height: 92px; padding: 12px 0; margin-bottom: 24px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .header-band img { height: 64px; margin: 0 0 0 20px; flex-shrink: 0; }
    .header-info { flex: 1; text-align: right; padding: 0 28px; }
    .header-info .title { color: #fff; font-size: 18px; font-weight: 800; }
    .header-info .sub { color: rgba(255,255,255,0.9); font-size: 12px; margin-top: 3px; }
    .header-info .meta { color: rgba(255,255,255,0.85); font-size: 11px; margin-top: 5px; line-height: 1.4; }
    .header-info strong { color: #fff; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 22px; }
    .kpi-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px; border-left-width: 4px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .kpi-label { color: #94a3b8; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 1.4px; margin-bottom: 6px; }
    .kpi-value { font-size: 34px; font-weight: 900; line-height: 1; margin-bottom: 4px; }
    .kpi-sub { color: #64748b; font-size: 10px; font-weight: 500; }
    .section { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 20px; page-break-inside: avoid; }
    .section-detail { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; margin-bottom: 20px; }
    .section-title { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
    .section-accent { width: 4px; height: 18px; border-radius: 4px; background: linear-gradient(180deg, #065E94, #00a2bb); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .section-title p { color: #1e293b; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; }
    .efficiency { background: linear-gradient(135deg, #f0f9ff, #e0f2fe); border: 1px solid #bae6fd; border-radius: 14px; padding: 18px 24px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between; -webkit-print-color-adjust: exact; print-color-adjust: exact; page-break-inside: avoid; }
    .efficiency-pct { color: #065E94; font-size: 38px; font-weight: 900; }
    .efficiency-label { color: #0369a1; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .efficiency-sub { color: #0284c7; font-size: 11px; margin-top: 4px; }
    .progress-track { width: 200px; height: 8px; background: #bae6fd; border-radius: 99px; overflow: hidden; margin-bottom: 8px; }
    .progress-fill { height: 100%; background: linear-gradient(90deg, #065E94, #00a2bb); border-radius: 99px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #f8fafc; color: #64748b; font-weight: 700; text-transform: uppercase; font-size: 9px; letter-spacing: 0.7px; padding: 7px 8px; text-align: left; border-bottom: 2px solid #e2e8f0; }
    td { padding: 7px 8px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    tr:last-child td { border-bottom: none; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 20px; }
    .footer { border-top: 2px solid #e2e8f0; margin-top: 28px; padding-top: 18px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; }
    .footer-left p { color: #94a3b8; font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .footer-left p+p { color: #cbd5e1; font-size: 9px; margin-top: 2px; }
    .firma { text-align: center; }
    .firma-espacio { width: 200px; height: 42px; }
    .firma-linea { width: 200px; height: 1px; background: #94a3b8; margin-bottom: 6px; }
    .firma-nombre { color: #475569; font-size: 11px; font-weight: 700; }
    @media print {
      body { background: #fff; }
      .page { padding: 0 16px 24px; }
      @page { margin: 12mm 10mm; size: A4; }
    }
  </style>
</head>
<body>
<div class="page">
  <div class="header-band">
    <img src="${window.location.origin}/logo-pba.png" alt="PBA" onerror="this.style.display='none'"/>
    <div class="header-info">
      <p class="title">Reporte Estadístico CTI</p>
      <p class="sub">Dirección de Informática — Delegación III</p>
      <p class="meta">
        Período: <strong>${escapeHtml(periodoLabel)}</strong> &nbsp;|&nbsp;
        Área: <strong>${escapeHtml(areaSeleccionada === 'todas' ? 'Todas' : areaSeleccionada)}</strong> &nbsp;|&nbsp;
        Dependencia: <strong>${escapeHtml(dependenciaLabel)}</strong><br/>
        Emitido: <strong>${escapeHtml(fechaEmision)}</strong>
      </p>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card" style="border-left-color:#065E94">
      <p class="kpi-label">Total Solicitudes</p>
      <p class="kpi-value" style="color:#065E94">${totalTickets}</p>
      <p class="kpi-sub">en el período</p>
    </div>
    <div class="kpi-card" style="border-left-color:#00a2bb">
      <p class="kpi-label">Resueltos</p>
      <p class="kpi-value" style="color:#00a2bb">${resueltos}</p>
      <p class="kpi-sub">${tasaResolucion}% del total</p>
    </div>
    <div class="kpi-card" style="border-left-color:#f59e0b">
      <p class="kpi-label">En Proceso</p>
      <p class="kpi-value" style="color:#f59e0b">${enProceso}</p>
      <p class="kpi-sub">${activosCount} activos totales</p>
    </div>
    <div class="kpi-card" style="border-left-color:#ef4444">
      <p class="kpi-label">Urgentes</p>
      <p class="kpi-value" style="color:#ef4444">${urgentes}</p>
      <p class="kpi-sub">${altaCount} prioridad alta</p>
    </div>
  </div>

  <div class="efficiency">
    <div>
      <p class="efficiency-label">Índice de Eficiencia Operativa</p>
      <p class="efficiency-pct">${tasaResolucion}<span style="font-size:20px;font-weight:700">%</span></p>
      <p class="efficiency-sub">${resueltos} tickets resueltos de ${totalTickets} ingresados</p>
    </div>
    <div>
      <div class="progress-track"><div class="progress-fill" style="width:${tasaResolucion}%"></div></div>
      <p style="color:#0369a1;font-size:11px;font-weight:600">${activosCount} tickets aún activos (${enProceso} en proceso)</p>
      ${urgentes > 0 ? `<p style="color:#dc2626;font-size:11px;font-weight:700;margin-top:4px">⚠️ ${urgentes} ticket${urgentes > 1 ? 's' : ''} de carácter urgente</p>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-title"><div class="section-accent"></div><p>${escapeHtml(chartTitle)}</p></div>
    ${mainChartSvg}
  </div>

  <div class="two-col">
    <div class="section" style="margin-bottom:0">
      <div class="section-title"><div class="section-accent"></div><p>Desglose por Área / Categoría</p></div>
      ${porArea.length === 0
        ? '<p style="color:#94a3b8;text-align:center;padding:18px 0;font-size:11px">Sin datos</p>'
        : `<table><thead><tr><th>Área</th><th style="text-align:right">Total</th><th style="text-align:right">Resueltos</th><th style="text-align:right">% Res.</th></tr></thead><tbody>${areaRows}</tbody></table>`
      }
    </div>
    <div class="section" style="margin-bottom:0">
      <div class="section-title"><div class="section-accent"></div><p>Pedidos por Dependencia (Top 15)</p></div>
      ${depSlice.length === 0
        ? '<p style="color:#94a3b8;text-align:center;padding:18px 0;font-size:11px">Sin datos de dependencias</p>'
        : `<table><thead><tr><th>#</th><th>Dependencia</th><th>Distribución</th><th style="text-align:right">Total</th></tr></thead><tbody>${depRows}</tbody></table>`
      }
    </div>
  </div>

  ${!isJefe && topResolutoresTodos.length > 0 ? `
  <div class="section">
    <div class="section-title"><div class="section-accent"></div><p>Productividad Completa por Agente (${topResolutoresTodos.length})</p></div>
    <table><thead><tr><th></th><th>Técnico</th><th>Desempeño</th><th style="text-align:right">Resueltos</th></tr></thead><tbody>${resolRows}</tbody></table>
  </div>` : ''}

  <div class="section-detail">
    <div class="section-title"><div class="section-accent"></div><p>Detalle de Solicitudes (${ticketsFiltrados.length}${ticketsFiltrados.length > maxDetalle ? ` — mostrando primeros ${maxDetalle}` : ''})</p></div>
    ${ticketsParaDetalle.length === 0
      ? '<p style="color:#94a3b8;text-align:center;padding:18px 0;font-size:11px">No hay tickets en este período/filtro</p>'
      : `<table><thead><tr><th>Fecha</th><th>Título / Trabajo realizado</th><th>Área</th><th>Dependencia</th><th>Prioridad</th><th>Estado</th><th>Responsable</th></tr></thead><tbody>${detalleRows}</tbody></table>`
    }
  </div>

  <div class="footer">
    <div class="footer-left">
      <p>Sistema de Control de Tickets Informáticos — CTI</p>
      <p>Documento generado automáticamente. Confidencial de uso interno.</p>
    </div>
    <div class="firma">
      <div class="firma-espacio"></div>
      <div class="firma-linea"></div>
      <p class="firma-nombre">Dir. de Informática</p>
    </div>
  </div>
</div>
<script>window.onload = function() { setTimeout(function() { window.print(); }, 600); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=980,height=820');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  const selectCls = 'px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer outline-none border bg-white/95 border-slate-200 text-slate-800 focus:ring-2 focus:ring-indigo-500/20 dark:bg-slate-900/80 dark:border-neutral-800 dark:text-neutral-100 dark:focus:ring-indigo-500/30';

  const chartTitleWeb = tipoPeriodo === 'anual'
    ? `Flujo Mensual de Tickets (${anioSeleccionado})`
    : tipoPeriodo === 'mensual'
      ? `Flujo Diario (${MESES[parseInt(mesSeleccionado)]} ${anioSeleccionado})`
      : `Flujo Semanal (${semanaActiva?.shortLabel || ''})`;

  return (
    <div style={{
      width: '100%',
      overflowY: 'auto',
      maxHeight: 'calc(100vh - 180px)',
      textShadow: themeMode === 'wallpaper' ? '0 2px 6px rgba(0,0,0,0.95)' : 'none'
    }} className="custom-scrollbar px-3 pb-8">

      {/* Header + Barra de Filtros */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ color: visualTheme.titleColor, fontSize: 24, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 10, letterSpacing: '-0.03em' }}>
              <span style={{ color: visualTheme.accentNuevos, display: 'flex', alignItems: 'center' }}>
                <Icon d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" size={24} stroke={visualTheme.accentNuevos} />
              </span>
              Estadísticas y Reportes
            </h1>
            <p style={{ color: visualTheme.subColor, fontSize: 12, marginTop: 2, fontWeight: 550 }}>
              Clickeá cualquier widget para ver la estadística completa · {periodoLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:pr-8">
            <button
              onClick={exportarExcel}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              title="Descargar reporte en Excel (.xlsx)"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              Excel
            </button>
            <button
              onClick={exportarPDF}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-[#065E94] to-[#043d63] dark:from-cyan-500 dark:to-cyan-600 hover:opacity-90 text-white shadow-[0_4px_15px_-3px_rgba(6,94,148,0.4)] transition-all flex items-center gap-2 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
              Exportar PDF
            </button>
          </div>
        </div>

        {/* Barra de Filtros: Tipo Período + Año/Mes/Semana + Área + Dependencia */}
        <div
          style={{ background: visualTheme.cardBg, border: `1px solid ${visualTheme.cardBorder}`, borderRadius: 18 }}
          className="p-3 flex flex-wrap items-center gap-2.5 backdrop-blur-md"
        >
          {/* Selector Tipo de Período */}
          <div className="flex items-center rounded-xl p-1 bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/10">
            {[
              { id: 'semanal', label: 'Semanal' },
              { id: 'mensual', label: 'Mensual' },
              { id: 'anual', label: 'Anual' },
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setTipoPeriodo(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tipoPeriodo === p.id
                    ? 'bg-[#065E94] dark:bg-cyan-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:opacity-80'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Año */}
          <select value={anioSeleccionado} onChange={e => handleAnioChange(e.target.value)} className={selectCls}>
            {aniosDisponibles.map(a => <option key={a} value={a}>{a}</option>)}
          </select>

          {/* Mes (solo si Mensual) */}
          {tipoPeriodo === 'mensual' && (
            <select value={mesSeleccionado} onChange={e => setMesSeleccionado(e.target.value)} className={selectCls}>
              {MESES.map((m, i) => <option key={i} value={i}>{m} {anioSeleccionado}</option>)}
            </select>
          )}

          {/* Semana (solo si Semanal) */}
          {tipoPeriodo === 'semanal' && (
            <select value={semanaSeleccionada} onChange={e => setSemanaSeleccionada(e.target.value)} className={`${selectCls} max-w-[230px]`}>
              {semanasDelAnio.map(w => <option key={w.index} value={w.index}>{w.label}</option>)}
            </select>
          )}

          {/* Área / Categoría */}
          <select value={areaSeleccionada} onChange={e => setAreaSeleccionada(e.target.value)} className={selectCls}>
            <option value="todas">Todas las áreas</option>
            {areasDisponibles.map(a => <option key={a} value={a}>Área: {a}</option>)}
          </select>

          {/* Dependencia / Sección */}
          <select value={dependenciaSeleccionada} onChange={e => setDependenciaSeleccionada(e.target.value)} className={`${selectCls} max-w-[230px]`}>
            <option value="todas">Todas las dependencias</option>
            {dependenciasDisponibles.map(d => <option key={d.key} value={d.key}>Dep: {d.label}</option>)}
          </select>

          {hayFiltrosExtra && (
            <button
              onClick={() => { setAreaSeleccionada('todas'); setDependenciaSeleccionada('todas'); }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Principales (Clickables) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <StatCard
          theme={visualTheme}
          icon="tickets"
          label="Total Tickets"
          value={totalTickets}
          sub={`${solicitudCount} solicitud · ${enEsperaCount} en espera`}
          accent={visualTheme.accentNuevos}
          onClick={() => setModalState({ type: 'tickets', title: 'Todos los Tickets del Período', items: ticketsFiltrados })}
        />
        <StatCard
          theme={visualTheme}
          icon="check"
          label="Resueltos"
          value={resueltos}
          sub={`${tasaResolucion}% tasa de resolución`}
          accent={visualTheme.accentResueltos}
          onClick={() => setModalState({ type: 'tickets', title: 'Tickets Resueltos', items: resueltosList })}
        />
        <StatCard
          theme={visualTheme}
          icon="urgent"
          label="Urgentes"
          value={urgentes}
          sub={`${altaCount} prioridad alta`}
          accent={visualTheme.accentUrgentes}
          onClick={() => setModalState({ type: 'tickets', title: 'Tickets Urgentes', items: urgentesList })}
        />
        <StatCard
          theme={visualTheme}
          icon="process"
          label="En Proceso"
          value={enProceso}
          sub={`${activosCount} activos · ${sinAsignarList.length} sin asignar`}
          accent={visualTheme.accentEnProceso}
          onClick={() => setModalState({ type: 'tickets', title: 'Tickets En Proceso', items: enProcesoList })}
        />
      </div>

      {/* Tira de Métricas Secundarias */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div
          style={{ background: visualTheme.cardBg, border: `1px solid ${visualTheme.cardBorder}`, borderRadius: 16 }}
          className="px-4 py-3 backdrop-blur-md"
        >
          <p style={{ color: visualTheme.subColor }} className="text-[10px] font-bold uppercase tracking-wider">Promedio Diario</p>
          <p style={{ color: visualTheme.titleColor }} className="text-lg font-black mt-0.5">{promedioDiario} <span className="text-xs font-semibold opacity-60">tickets/día</span></p>
        </div>
        <div
          onClick={() => setModalState({ type: 'tickets', title: 'Tickets Activos Sin Asignar', items: sinAsignarList })}
          style={{ background: visualTheme.cardBg, border: `1px solid ${visualTheme.cardBorder}`, borderRadius: 16 }}
          className="px-4 py-3 backdrop-blur-md cursor-pointer hover:opacity-85 transition-opacity"
          title="Click para ver tickets sin asignar"
        >
          <p style={{ color: visualTheme.subColor }} className="text-[10px] font-bold uppercase tracking-wider">Sin Asignar (Activos)</p>
          <p style={{ color: sinAsignarList.length > 0 ? visualTheme.accentUrgentes : visualTheme.accentResueltos }} className="text-lg font-black mt-0.5">
            {sinAsignarList.length} <span className="text-xs font-semibold opacity-60">tickets ↗</span>
          </p>
        </div>
        <div
          onClick={() => setModalState({ type: 'areas', title: 'Estadística Completa por Área', items: porArea })}
          style={{ background: visualTheme.cardBg, border: `1px solid ${visualTheme.cardBorder}`, borderRadius: 16 }}
          className="px-4 py-3 backdrop-blur-md cursor-pointer hover:opacity-85 transition-opacity"
        >
          <p style={{ color: visualTheme.subColor }} className="text-[10px] font-bold uppercase tracking-wider">Áreas Activas</p>
          <p style={{ color: visualTheme.titleColor }} className="text-lg font-black mt-0.5">{porArea.length} <span className="text-xs font-semibold opacity-60">categorías ↗</span></p>
        </div>
        <div
          onClick={() => setModalState({ type: 'dependencias', title: 'Todas las Dependencias', items: porDependencia })}
          style={{ background: visualTheme.cardBg, border: `1px solid ${visualTheme.cardBorder}`, borderRadius: 16 }}
          className="px-4 py-3 backdrop-blur-md cursor-pointer hover:opacity-85 transition-opacity"
        >
          <p style={{ color: visualTheme.subColor }} className="text-[10px] font-bold uppercase tracking-wider">Dependencias</p>
          <p style={{ color: visualTheme.titleColor }} className="text-lg font-black mt-0.5">{porDependencia.length} <span className="text-xs font-semibold opacity-60">secciones ↗</span></p>
        </div>
      </div>

      {/* Gráfico Principal Adaptativo (Clickable) */}
      <SectionCard
        title={chartTitleWeb}
        icon={ICONS.calendar}
        theme={visualTheme}
        badge="Ver tabla"
        onClick={() => setModalState({
          type: 'flujo',
          title: chartTitleWeb,
          chartData: flujoPrincipal,
          chartKind: tipoPeriodo === 'anual' ? 'area' : 'bar',
          xKey: 'label',
          items: flujoPrincipal,
        })}
      >
        <ResponsiveContainer width="100%" height={235}>
          {tipoPeriodo === 'anual' ? (
            <AreaChart data={flujoPrincipal} margin={{ left: -15, right: 10, top: 10 }}>
              <defs>
                <linearGradient id="gNuevos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={visualTheme.accentNuevos} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={visualTheme.accentNuevos} stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gResueltos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={visualTheme.accentResueltos} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={visualTheme.accentResueltos} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<TooltipCustom theme={visualTheme} />} cursor={{ stroke: visualTheme.gridColor, strokeWidth: 1.5 }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ color: visualTheme.subColor, fontSize: 12, paddingTop: 10 }} />
              <Area type="monotone" dataKey="cantidad" name="Creados" stroke={visualTheme.accentNuevos} fill="url(#gNuevos)" strokeWidth={3} dot={{ fill: visualTheme.accentNuevos, r: 4, strokeWidth: 2, stroke: visualTheme.cardBg }} activeDot={{ r: 6 }} isAnimationActive={false} />
              <Area type="monotone" dataKey="resueltos" name="Resueltos" stroke={visualTheme.accentResueltos} fill="url(#gResueltos)" strokeWidth={3} dot={{ fill: visualTheme.accentResueltos, r: 4, strokeWidth: 2, stroke: visualTheme.cardBg }} activeDot={{ r: 6 }} isAnimationActive={false} />
            </AreaChart>
          ) : (
            <BarChart data={flujoPrincipal} margin={{ left: -15, right: 10, top: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<TooltipCustom theme={visualTheme} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ color: visualTheme.subColor, fontSize: 12, paddingTop: 10 }} />
              <Bar dataKey="cantidad" name="Creados" fill={visualTheme.accentNuevos} radius={[5, 5, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="resueltos" name="Resueltos" fill={visualTheme.accentResueltos} radius={[5, 5, 0, 0]} isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </SectionCard>

      {/* Fila: Por Área/Categoría + Estados & Prioridades */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <SectionCard
          title="Tickets por Área / Categoría"
          icon={ICONS.layers}
          theme={visualTheme}
          badge={porArea.length > 0 ? `${porArea.length} áreas` : undefined}
          onClick={() => setModalState({ type: 'areas', title: 'Estadística Completa por Área / Categoría', items: porArea })}
        >
          {porArea.length === 0 ? (
            <p style={{ color: visualTheme.subColor, textAlign: 'center', padding: '28px 0', fontSize: 13 }}>Sin datos de áreas</p>
          ) : (
            <div className="flex flex-col gap-3.5">
              {porArea.slice(0, 6).map((a, i) => {
                const max = porArea[0].value;
                const tasa = a.value ? Math.round((a.resueltos / a.value) * 100) : 0;
                const color = visualTheme.palette[i % visualTheme.palette.length];
                return (
                  <div key={a.name} className="flex items-center gap-3">
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                    <span style={{ fontSize: 12, color: visualTheme.titleColor, fontWeight: 700 }} className="flex-1 truncate">{a.name}</span>
                    <span style={{ fontSize: 10, color: visualTheme.subColor, fontWeight: 600 }}>{tasa}% res.</span>
                    <div style={{ width: 100, height: 7, background: themeMode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.07)', borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}>
                      <div style={{ width: `${Math.round((a.value / max) * 100)}%`, height: '100%', borderRadius: 10, background: color }} />
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 900, color: visualTheme.titleColor, width: 28, textAlign: 'right' }}>{a.value}</span>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Distribución por Estado y Prioridad"
          icon={ICONS.tag}
          theme={visualTheme}
          badge="Ver detalle"
          onClick={() => setModalState({
            type: 'estados_prioridades',
            title: 'Distribución por Estado y Prioridad',
            estados: porEstado,
            prioridades: porPrioridad,
            items: [...porEstado, ...porPrioridad],
          })}
        >
          {totalTickets === 0 ? (
            <p style={{ color: visualTheme.subColor, textAlign: 'center', padding: '28px 0', fontSize: 13 }}>Sin tickets en el período</p>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p style={{ color: visualTheme.subColor }} className="text-[10px] font-extrabold uppercase tracking-wider mb-2.5">Estados</p>
                <div className="space-y-2">
                  {porEstado.map((e, i) => (
                    <div key={e.name} className="flex items-center justify-between text-xs">
                      <span style={{ color: visualTheme.titleColor }} className="font-semibold truncate pr-2">{e.name}</span>
                      <span style={{ color: visualTheme.palette[i % visualTheme.palette.length] }} className="font-black shrink-0">{e.value} <span className="opacity-60 font-semibold">({e.pct}%)</span></span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p style={{ color: visualTheme.subColor }} className="text-[10px] font-extrabold uppercase tracking-wider mb-2.5">Prioridades</p>
                <div className="space-y-2">
                  {porPrioridad.map((p) => (
                    <div key={p.name} className="flex items-center justify-between text-xs">
                      <span style={{ color: visualTheme.titleColor }} className="font-semibold truncate pr-2">{p.name}</span>
                      <span style={{ color: p.name === 'Urgente' ? visualTheme.accentUrgentes : visualTheme.titleColor }} className="font-black shrink-0">{p.value} <span className="opacity-60 font-semibold">({p.pct}%)</span></span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Fila: Por Dependencia + Productividad por Agente */}
      <div className={`grid grid-cols-1 ${!isJefe ? 'lg:grid-cols-2' : ''} gap-4 mt-4`}>
        <SectionCard
          title="Pedidos por Dependencia"
          icon={ICONS.building}
          theme={visualTheme}
          badge={porDependencia.length > 0 ? `Ver todas (${porDependencia.length})` : undefined}
          onClick={() => setModalState({ type: 'dependencias', title: 'Pedidos por Dependencia / Sección (Completo)', items: porDependencia })}
        >
          {porDependencia.length === 0 ? (
            <p style={{ color: visualTheme.subColor, textAlign: 'center', padding: '32px 0', fontSize: 13, fontWeight: 500 }}>Sin información de dependencias</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13, marginTop: 4 }}>
              {porDependencia.slice(0, 7).map((d, i) => {
                const max = porDependencia[0].value;
                const barColor = themeMode === 'light' ? 'rgba(15, 23, 42, 0.8)' : 'rgba(255, 255, 255, 0.8)';
                return (
                  <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: barColor, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: visualTheme.titleColor, fontWeight: 600, minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                    <div style={{ width: 100, height: 6, background: themeMode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)', borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}>
                      <div style={{ width: `${Math.round((d.value / max) * 100)}%`, height: '100%', borderRadius: 10, background: barColor }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 800, color: visualTheme.titleColor, width: 26, textAlign: 'right', flexShrink: 0 }}>{d.value}</span>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        {!isJefe && (
          <SectionCard
            title="Productividad (por agente)"
            icon={ICONS.star}
            theme={visualTheme}
            badge={topResolutoresTodos.length > 0 ? `Ver todos (${topResolutoresTodos.length})` : undefined}
            onClick={() => setModalState({ type: 'agentes', title: 'Productividad Completa por Agente', items: [...estadisticasAgentes].sort((a, b) => b.resueltos - a.resueltos || b.asignados - a.asignados) })}
          >
            {topResolutoresTodos.length === 0 ? (
              <p style={{ color: visualTheme.subColor, textAlign: 'center', padding: '32px 0', fontSize: 13, fontWeight: 500 }}>Sin tickets resueltos en este filtro</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>
                {topResolutoresTodos.slice(0, 7).map((r, i) => {
                  const max = topResolutoresTodos[0].resueltos;
                  const pct = Math.round((r.resueltos / max) * 100);
                  const medals = ['🥇', '🥈', '🥉'];
                  return (
                    <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 15, width: 24, textAlign: 'center', flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
                        {i < 3 ? medals[i] : <span style={{ color: visualTheme.subColor, fontSize: 11, fontWeight: 800 }}>{i + 1}</span>}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: visualTheme.titleColor, minWidth: 90, maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.shortName}</span>
                      <div style={{ flex: 1, height: 8, background: themeMode === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 10, background: `linear-gradient(90deg, ${visualTheme.accentResueltos}, ${visualTheme.accentNuevos})` }} />
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 900, color: visualTheme.accentResueltos, width: 28, textAlign: 'right', flexShrink: 0 }}>{r.resueltos}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        )}
      </div>

      {/* Tickets Asignados por Técnico (Clickable) */}
      {!isJefe && (
        <div style={{ marginTop: 16 }}>
          <SectionCard
            title="Tickets Asignados por Técnico"
            icon={ICONS.users}
            theme={visualTheme}
            badge={porAsignadoTodos.length > 0 ? `Ver todos (${porAsignadoTodos.length})` : undefined}
            onClick={() => setModalState({ type: 'asignados', title: 'Carga Completa de Tickets por Técnico', items: porAsignadoTodos })}
          >
            {porAsignadoTodos.length === 0 ? (
              <p style={{ color: visualTheme.subColor, textAlign: 'center', padding: '24px 0', fontSize: 13, fontWeight: 500 }}>Sin tickets asignados en este filtro</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={porAsignadoTodos.slice(0, 10)} margin={{ left: -15, right: 10, top: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
                  <XAxis dataKey="shortName" tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<TooltipCustom theme={visualTheme} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <Bar dataKey="asignados" name="Asignados" fill={visualTheme.subColor} radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {porAsignadoTodos.slice(0, 10).map((_, index) => (
                      <Cell key={`cell-${index}`} fill={visualTheme.palette[index % visualTheme.palette.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </SectionCard>
        </div>
      )}

      {/* Modal de Estadística Completa */}
      <EstadisticasModal
        key={modalState ? `${modalState.type}-${modalState.title}` : 'closed'}
        modalState={modalState}
        onClose={() => setModalState(null)}
        visualTheme={visualTheme}
        themeMode={themeMode}
        periodoLabel={`${periodoLabel}${areaSeleccionada !== 'todas' ? ` · ${areaSeleccionada}` : ''}${dependenciaSeleccionada !== 'todas' ? ` · ${dependenciaLabel}` : ''}`}
      />
    </div>
  );
}

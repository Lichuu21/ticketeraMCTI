import React, { useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, Legend, Cell
} from 'recharts';
import { formatFechaCorta } from '../utils/date';

const PRIORITY_BADGE = {
  Urgente: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
  Alta: { bg: 'rgba(249, 115, 22, 0.15)', color: '#f97316', border: 'rgba(249, 115, 22, 0.3)' },
  Media: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
  Baja: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
};

const STATE_BADGE = {
  Resuelto: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
  'En proceso': { bg: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4', border: 'rgba(6, 182, 212, 0.3)' },
  'En espera': { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
  Solicitud: { bg: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', border: 'rgba(99, 102, 241, 0.3)' },
};

const DEFAULT_BADGE = { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' };

const ModalTooltip = ({ active, payload, label, theme }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: theme.tooltipBg,
      border: `1px solid ${theme.tooltipBorder}`,
      borderRadius: 12,
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.25)',
      backdropFilter: 'blur(12px)',
      textShadow: 'none',
      padding: '10px 14px'
    }}>
      {label && (
        <p style={{ color: theme.subColor, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5 }}>
          {label}
        </p>
      )}
      {payload.map((p, i) => (
        <p key={i} style={{ fontSize: 12, fontWeight: 700, color: p.color || theme.tooltipText, margin: '2px 0' }}>
          {p.name}: <span style={{ color: theme.tooltipText }}>{p.value}</span>
        </p>
      ))}
    </div>
  );
};

function filterTicketsByQuery(list, q) {
  if (!q) return list;
  return list.filter(t =>
    (t.titulo || '').toLowerCase().includes(q) ||
    (t.descripcion || '').toLowerCase().includes(q) ||
    (t.area || '').toLowerCase().includes(q) ||
    (t.seccion_solicitante || '').toLowerCase().includes(q) ||
    (t.solicitante || '').toLowerCase().includes(q) ||
    (t.responsable || '').toLowerCase().includes(q) ||
    (t.estado || '').toLowerCase().includes(q) ||
    (t.prioridad || '').toLowerCase().includes(q) ||
    String(t.id || '').includes(q)
  );
}

function getModalFilterConfig(type, modalState, allTickets) {
  if (!modalState || type === 'tickets') return null;

  if (type === 'dependencias') {
    return {
      resumenLabel: 'Resumen por Dependencia',
      selectorLabel: 'Dependencia',
      options: (modalState.items || []).map(i => ({ name: i.name, value: i.value })),
      matchTicket: (t, sel) => (t.seccion_solicitante?.trim() || '').toLowerCase() === sel.trim().toLowerCase(),
    };
  }
  if (type === 'areas') {
    return {
      resumenLabel: 'Resumen por Área',
      selectorLabel: 'Área',
      options: (modalState.items || []).map(i => ({ name: i.name, value: i.value })),
      matchTicket: (t, sel) => (t.area?.trim() || 'Sin área').toLowerCase() === sel.trim().toLowerCase(),
    };
  }
  if (type === 'agentes' || type === 'asignados') {
    return {
      resumenLabel: type === 'agentes' ? 'Resumen por Agente' : 'Resumen por Técnico',
      selectorLabel: type === 'agentes' ? 'Agente' : 'Técnico',
      options: (modalState.items || []).map(i => ({ name: i.name, value: type === 'agentes' ? (i.resueltos ?? i.asignados) : i.asignados })),
      matchTicket: (t, sel) => {
        if (!t.responsable) return false;
        const list = t.responsable.split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
        return list.includes(sel.trim().toLowerCase());
      },
    };
  }
  if (type === 'estados_prioridades') {
    const estOpts = (modalState.estados || []).map(e => ({ name: `Estado: ${e.name}`, value: e.value }));
    const prioOpts = (modalState.prioridades || []).map(p => ({ name: `Prioridad: ${p.name}`, value: p.value }));
    return {
      resumenLabel: 'Resumen Estado y Prioridad',
      selectorLabel: 'Filtro',
      options: [{ name: 'Todos', value: allTickets.length }, ...estOpts, ...prioOpts],
      matchTicket: (t, sel) => {
        if (!sel || sel === 'Todos') return true;
        if (sel.startsWith('Estado: ')) return (t.estado || '') === sel.slice('Estado: '.length);
        if (sel.startsWith('Prioridad: ')) return (t.prioridad || 'Media') === sel.slice('Prioridad: '.length);
        return true;
      },
    };
  }
  if (type === 'flujo') {
    return {
      resumenLabel: 'Gráfico y Tabla',
      selectorLabel: '',
      options: [],
      matchTicket: () => true,
    };
  }
  if (type === 'horarios') {
    return {
      resumenLabel: 'Resumen por Franja Horaria',
      selectorLabel: 'Franja',
      options: (modalState.items || []).filter(i => i.cantidad > 0).map(i => ({ name: i.rango || i.label, value: i.cantidad, hora: i.hora })),
      matchTicket: (t, sel) => {
        if (!t.fecha_creacion) return false;
        const d = new Date(t.fecha_creacion);
        if (isNaN(d.getTime())) return false;
        const hStr = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', hourCycle: 'h23' }).format(d);
        const h = parseInt(hStr, 10);
        return sel.startsWith(`${String(h).padStart(2, '0')}:`);
      },
    };
  }
  if (type === 'dias_actividad') {
    const wdMap = { Mon: 'Lun', Tue: 'Mar', Wed: 'Mié', Thu: 'Jue', Fri: 'Vie', Sat: 'Sáb', Sun: 'Dom' };
    return {
      resumenLabel: 'Resumen por Día',
      selectorLabel: 'Día',
      options: (modalState.items || []).map(i => ({ name: i.name, value: i.cantidad })),
      matchTicket: (t, sel) => {
        if (!t.fecha_creacion) return false;
        const d = new Date(t.fecha_creacion);
        if (isNaN(d.getTime())) return false;
        const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short' }).format(d);
        return (wdMap[wd] || 'Lun') === sel;
      },
    };
  }
  if (type === 'tiempo_cierre') {
    return {
      resumenLabel: 'Tiempos de Cierre',
      selectorLabel: '',
      options: [],
      matchTicket: (t) => t.estado === 'Resuelto',
    };
  }
  if (type === 'horas_dependencia') {
    return {
      resumenLabel: 'Horas por Departamento',
      selectorLabel: 'Departamento',
      options: (modalState.items || []).map(i => ({ name: i.name, value: `${i.horas}h` })),
      matchTicket: (t, sel) => {
        const dep = t.seccion_solicitante?.trim() || 'Sin especificar';
        return dep.toLowerCase() === sel.trim().toLowerCase();
      },
    };
  }
  return null;
}

const TicketDetailCard = ({ ticket, contextLabel, onBack, visualTheme, borderCol }) => {
  const pStyle = PRIORITY_BADGE[ticket.prioridad] || DEFAULT_BADGE;
  const sStyle = STATE_BADGE[ticket.estado] || DEFAULT_BADGE;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          style={{ border: `1px solid ${borderCol}` }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold hover:opacity-80 transition-opacity cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
          Volver al listado
        </button>
        {contextLabel && (
          <span className="text-xs font-bold" style={{ color: visualTheme.subColor }}>
            <strong style={{ color: visualTheme.titleColor }}>{contextLabel}</strong>
          </span>
        )}
      </div>

      <div
        style={{
          border: `1px solid ${borderCol}`,
          background: visualTheme.isLight ? '#f8fafc' : 'rgba(255,255,255,0.03)',
        }}
        className="rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>
              Ticket #{ticket.id}
            </span>
            <h4 className="text-base sm:text-lg font-black leading-snug">{ticket.titulo}</h4>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span style={{ background: pStyle.bg, color: pStyle.color, border: `1px solid ${pStyle.border}` }} className="px-2.5 py-1 rounded-full text-[11px] font-bold">
              {ticket.prioridad || 'Media'}
            </span>
            <span style={{ background: sStyle.bg, color: sStyle.color, border: `1px solid ${sStyle.border}` }} className="px-2.5 py-1 rounded-full text-[11px] font-bold">
              {ticket.estado}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs pt-2" style={{ borderTop: `1px solid ${borderCol}` }}>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>Área</p>
            <p className="font-bold mt-0.5">{ticket.area || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>Dependencia</p>
            <p className="font-bold mt-0.5">{ticket.seccion_solicitante || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>Fecha de creación</p>
            <p className="font-bold mt-0.5">{formatFechaCorta(ticket.fecha_creacion)}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>Solicitante</p>
            <p className="font-bold mt-0.5">{ticket.solicitante || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>Responsable</p>
            <p className="font-bold mt-0.5">{ticket.responsable || 'Sin asignar'}</p>
          </div>
        </div>

        <div className="pt-2" style={{ borderTop: `1px solid ${borderCol}` }}>
          <p className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: visualTheme.subColor }}>Descripción / Trabajo solicitado</p>
          <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap opacity-90">
            {ticket.descripcion?.trim() || 'Sin descripción registrada.'}
          </p>
        </div>
      </div>
    </div>
  );
};

const TicketListTable = ({ tickets, onSelectTicket, emptyMessage, visualTheme, borderCol, rowHover }) => (
  <div className="overflow-x-auto">
    {tickets.length === 0 ? (
      <p style={{ color: visualTheme.subColor }} className="text-center py-10 text-sm">
        {emptyMessage || 'No hay tickets que coincidan.'}
      </p>
    ) : (
      <table className="w-full text-xs text-left">
        <thead>
          <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
            <th className="py-2.5 px-2">Fecha</th>
            <th className="py-2.5 px-2">Título</th>
            <th className="py-2.5 px-2">Área</th>
            <th className="py-2.5 px-2">Dependencia</th>
            <th className="py-2.5 px-2">Prioridad</th>
            <th className="py-2.5 px-2">Estado</th>
            <th className="py-2.5 px-2">Responsable</th>
            <th className="py-2.5 px-2 text-right">Detalle</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map(t => {
            const pStyle = PRIORITY_BADGE[t.prioridad] || DEFAULT_BADGE;
            const sStyle = STATE_BADGE[t.estado] || DEFAULT_BADGE;
            return (
              <tr
                key={t.id}
                onClick={() => onSelectTicket(t)}
                style={{ borderBottom: `1px solid ${borderCol}` }}
                className={`${rowHover} cursor-pointer transition-colors`}
              >
                <td className="py-2.5 px-2 whitespace-nowrap" style={{ color: visualTheme.subColor }}>{formatFechaCorta(t.fecha_creacion)}</td>
                <td className="py-2.5 px-2 font-bold max-w-[230px] truncate" title={t.titulo}>{t.titulo}</td>
                <td className="py-2.5 px-2 whitespace-nowrap">{t.area || '—'}</td>
                <td className="py-2.5 px-2 max-w-[140px] truncate" title={t.seccion_solicitante}>{t.seccion_solicitante || '—'}</td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span style={{ background: pStyle.bg, color: pStyle.color, border: `1px solid ${pStyle.border}` }} className="px-2 py-0.5 rounded-full text-[10px] font-bold">
                    {t.prioridad || 'Media'}
                  </span>
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span style={{ background: sStyle.bg, color: sStyle.color, border: `1px solid ${sStyle.border}` }} className="px-2 py-0.5 rounded-full text-[10px] font-bold">
                    {t.estado}
                  </span>
                </td>
                <td className="py-2.5 px-2 max-w-[140px] truncate" title={t.responsable}>{t.responsable || 'Sin asignar'}</td>
                <td className="py-2.5 px-2 text-right">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onSelectTicket(t); }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                  >
                    Ver
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    )}
  </div>
);

export default function EstadisticasModal({ modalState, tickets = [], onClose, visualTheme, themeMode, periodoLabel }) {
  const [busqueda, setBusqueda] = useState('');
  const [vistaModo, setVistaModo] = useState('resumen'); // 'resumen' | 'tickets'
  const [filtroDetalle, setFiltroDetalle] = useState('');
  const [ticketSeleccionado, setTicketSeleccionado] = useState(null);

  const handleClose = () => {
    setBusqueda('');
    setVistaModo('resumen');
    setFiltroDetalle('');
    setTicketSeleccionado(null);
    onClose();
  };

  const modalBg = visualTheme.isLight ? '#ffffff' : themeMode === 'blue' ? '#0f172a' : '#111827';
  const borderCol = visualTheme.isLight ? 'rgba(226, 232, 240, 0.9)' : 'rgba(255, 255, 255, 0.1)';
  const rowHover = visualTheme.isLight ? 'hover:bg-slate-50' : 'hover:bg-white/5';
  const inputBg = visualTheme.isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400'
    : 'bg-white/5 border-white/10 text-white placeholder-slate-400';

  const q = busqueda.trim().toLowerCase();
  const type = modalState?.type;
  const allModalTickets = useMemo(
    () => (modalState?.tickets || tickets || []),
    [modalState, tickets]
  );

  const filterCfg = useMemo(
    () => getModalFilterConfig(type, modalState, allModalTickets),
    [type, modalState, allModalTickets]
  );

  const filtroEfectivo = filtroDetalle || filterCfg?.options?.[0]?.name || '';

  const filteredItems = useMemo(() => {
    if (!modalState) return [];
    const items = modalState.items || [];
    if (modalState.type === 'tickets') {
      return filterTicketsByQuery(items, q);
    }
    if (!q) return items;
    return items.filter(item => (item.name || item.label || '').toLowerCase().includes(q));
  }, [modalState, q]);

  const ticketsDetalle = useMemo(() => {
    if (!modalState || !filterCfg) return [];
    const matched = filterCfg.options.length > 0 && filtroEfectivo
      ? allModalTickets.filter(t => filterCfg.matchTicket(t, filtroEfectivo))
      : allModalTickets;
    return filterTicketsByQuery(matched, q);
  }, [modalState, filterCfg, filtroEfectivo, allModalTickets, q]);

  if (!modalState) return null;

  const { title, subtitle, chartData, chartKind, xKey } = modalState;
  const enVistaTickets = type === 'tickets' || (filterCfg && vistaModo === 'tickets');
  const countLabel = enVistaTickets
    ? `${(type === 'tickets' ? filteredItems : ticketsDetalle).length} tickets`
    : `${filteredItems.length} registros`;

  const abrirDetalleConFiltro = (valor) => {
    setFiltroDetalle(valor);
    setTicketSeleccionado(null);
    setBusqueda('');
    setVistaModo('tickets');
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={handleClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: modalBg,
          border: `1px solid ${borderCol}`,
          color: visualTheme.titleColor,
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
        }}
        className="w-full max-w-5xl max-h-[88vh] rounded-3xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div
          style={{ borderBottom: `1px solid ${borderCol}` }}
          className="px-6 py-4 flex items-center justify-between gap-4 shrink-0"
        >
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black tracking-tight truncate">{title}</h3>
            <p style={{ color: visualTheme.subColor }} className="text-xs font-medium mt-0.5 truncate">
              {subtitle || periodoLabel} • {countLabel}
            </p>
          </div>
          <button
            onClick={handleClose}
            style={{ border: `1px solid ${borderCol}`, color: visualTheme.subColor }}
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:opacity-80 transition-opacity shrink-0 cursor-pointer"
            title="Cerrar"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Menú de vista (Resumen vs Detalle de Tickets) */}
        {filterCfg && (
          <div style={{ borderBottom: `1px solid ${borderCol}` }} className="px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="inline-flex items-center p-1 rounded-xl" style={{ background: visualTheme.isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)' }}>
              <button
                type="button"
                onClick={() => { setVistaModo('resumen'); setTicketSeleccionado(null); setBusqueda(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  vistaModo === 'resumen' ? 'bg-[#065E94] text-white shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
              >
                {filterCfg.resumenLabel}
              </button>
              <button
                type="button"
                onClick={() => { setVistaModo('tickets'); setTicketSeleccionado(null); setBusqueda(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  vistaModo === 'tickets' ? 'bg-[#065E94] text-white shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
              >
                Detalle de Tickets
              </button>
            </div>

            {vistaModo === 'tickets' && filterCfg.options.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: visualTheme.subColor }}>
                  {filterCfg.selectorLabel}:
                </span>
                <select
                  value={filtroEfectivo}
                  onChange={e => { setFiltroDetalle(e.target.value); setTicketSeleccionado(null); }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border outline-none cursor-pointer max-w-[260px] ${inputBg}`}
                >
                  {filterCfg.options.map(opt => (
                    <option key={opt.name} value={opt.name} className={visualTheme.isLight ? 'text-slate-800 bg-white' : 'text-white bg-slate-900'}>
                      {opt.name} ({opt.value})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Buscador */}
        {(type !== 'flujo' || vistaModo === 'tickets') && !ticketSeleccionado && (
          <div className="px-6 pt-4 pb-2 shrink-0">
            <div className="relative">
              <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                placeholder={
                  enVistaTickets
                    ? 'Buscar por título, área, dependencia, responsable, estado, #ID...'
                    : 'Buscar...'
                }
                className={`w-full pl-10 pr-4 py-2 rounded-xl text-sm border outline-none transition-all ${inputBg}`}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 custom-scrollbar space-y-5">
          {/* DETALLE DE TICKETS COMPARTIDO (para todas las estadísticas con pestaña Detalle de Tickets) */}
          {filterCfg && vistaModo === 'tickets' ? (
            ticketSeleccionado ? (
              <TicketDetailCard
                ticket={ticketSeleccionado}
                contextLabel={filterCfg.selectorLabel && filtroEfectivo ? `${filterCfg.selectorLabel}: ${filtroEfectivo}` : title}
                onBack={() => setTicketSeleccionado(null)}
                visualTheme={visualTheme}
                borderCol={borderCol}
              />
            ) : (
              <TicketListTable
                tickets={ticketsDetalle}
                onSelectTicket={setTicketSeleccionado}
                emptyMessage="No hay tickets que coincidan con este filtro en el período seleccionado."
                visualTheme={visualTheme}
                borderCol={borderCol}
                rowHover={rowHover}
              />
            )
          ) : (
            <>
              {/* 1. FLUJO COMPLETO */}
              {type === 'flujo' && chartData && (
                <>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {chartKind === 'area' ? (
                        <AreaChart data={chartData} margin={{ left: -10, right: 10, top: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
                          <XAxis dataKey={xKey} tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
                          <Tooltip content={<ModalTooltip theme={visualTheme} />} cursor={{ stroke: visualTheme.gridColor, strokeWidth: 1.5 }} />
                          <Legend iconType="circle" iconSize={8} />
                          <Area type="monotone" dataKey="cantidad" name="Creados" stroke={visualTheme.accentNuevos} fill={visualTheme.accentNuevos} fillOpacity={0.2} strokeWidth={3} />
                          <Area type="monotone" dataKey="resueltos" name="Resueltos" stroke={visualTheme.accentResueltos} fill={visualTheme.accentResueltos} fillOpacity={0.2} strokeWidth={3} />
                        </AreaChart>
                      ) : (
                        <BarChart data={chartData} margin={{ left: -10, right: 10, top: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
                          <XAxis dataKey={xKey} tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
                          <Tooltip content={<ModalTooltip theme={visualTheme} />} cursor={{ fill: visualTheme.isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.05)' }} />
                          <Legend iconType="circle" iconSize={8} />
                          <Bar dataKey="cantidad" name="Creados" fill={visualTheme.accentNuevos} radius={[6, 6, 0, 0]} />
                          <Bar dataKey="resueltos" name="Resueltos" fill={visualTheme.accentResueltos} radius={[6, 6, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2.5 px-3">Período</th>
                          <th className="py-2.5 px-3 text-right">Creados</th>
                          <th className="py-2.5 px-3 text-right">Resueltos</th>
                          <th className="py-2.5 px-3 text-right">% Resolución</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chartData.map((row, idx) => {
                          const pct = row.cantidad ? Math.round((row.resueltos / row.cantidad) * 100) : 0;
                          return (
                            <tr key={idx} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
                              <td className="py-2.5 px-3 font-bold">{row[xKey]}</td>
                              <td className="py-2.5 px-3 text-right font-semibold">{row.cantidad}</td>
                              <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentResueltos }}>{row.resueltos}</td>
                              <td className="py-2.5 px-3 text-right font-bold">{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* 2. PRODUCTIVIDAD COMPLETA POR AGENTE */}
              {type === 'agentes' && (
                <div className="overflow-x-auto">
                  {filteredItems.length === 0 ? (
                    <p style={{ color: visualTheme.subColor }} className="text-center py-10 text-sm">No se encontraron agentes.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2.5 px-3 w-10">#</th>
                          <th className="py-2.5 px-3">Agente</th>
                          <th className="py-2.5 px-3 w-44">Rendimiento</th>
                          <th className="py-2.5 px-3 text-right">Resueltos</th>
                          <th className="py-2.5 px-3 text-right">En Proceso</th>
                          <th className="py-2.5 px-3 text-right">Asignados</th>
                          <th className="py-2.5 px-3 text-right">Urgentes</th>
                          <th className="py-2.5 px-3 text-right">% Res.</th>
                          <th className="py-2.5 px-3 text-right">Tickets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const maxRes = Math.max(...filteredItems.map(a => a.resueltos || 0), 1);
                          const medals = ['🥇', '🥈', '🥉'];
                          return filteredItems.map((a, idx) => {
                            const pctBar = Math.round(((a.resueltos || 0) / maxRes) * 100);
                            const tasa = a.asignados ? Math.round((a.resueltos / a.asignados) * 100) : 0;
                            return (
                              <tr
                                key={a.name}
                                onClick={() => abrirDetalleConFiltro(a.name)}
                                style={{ borderBottom: `1px solid ${borderCol}` }}
                                className={`${rowHover} cursor-pointer transition-colors`}
                              >
                                <td className="py-3 px-3 font-bold text-center">{idx < 3 && !q ? medals[idx] : idx + 1}</td>
                                <td className="py-3 px-3 font-bold text-sm">{a.name}</td>
                                <td className="py-3 px-3">
                                  <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: visualTheme.isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)' }}>
                                    <div className="h-full rounded-full" style={{ width: `${pctBar}%`, background: `linear-gradient(90deg, ${visualTheme.accentResueltos}, ${visualTheme.accentNuevos})` }} />
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-black text-sm" style={{ color: visualTheme.accentResueltos }}>{a.resueltos}</td>
                                <td className="py-3 px-3 text-right font-semibold" style={{ color: visualTheme.accentEnProceso }}>{a.enProceso}</td>
                                <td className="py-3 px-3 text-right font-semibold">{a.asignados}</td>
                                <td className="py-3 px-3 text-right font-semibold" style={{ color: a.urgentes > 0 ? visualTheme.accentUrgentes : visualTheme.subColor }}>{a.urgentes}</td>
                                <td className="py-3 px-3 text-right font-bold">{tasa}%</td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(a.name); }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                                  >
                                    Ver tickets
                                  </button>
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* 3. ASIGNADOS COMPLETO POR TÉCNICO */}
              {type === 'asignados' && (
                <>
                  {filteredItems.length > 0 && (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={filteredItems} margin={{ left: -15, right: 10, top: 10, bottom: 25 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
                          <XAxis dataKey="shortName" tick={{ fill: visualTheme.axisColor, fontSize: 10, fontWeight: 600 }} axisLine={false} tickLine={false} interval={0} angle={-20} textAnchor="end" />
                          <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
                          <Tooltip content={<ModalTooltip theme={visualTheme} />} cursor={{ fill: visualTheme.isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.05)' }} />
                          <Bar dataKey="asignados" name="Asignados" radius={[6, 6, 0, 0]}>
                            {filteredItems.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={visualTheme.palette[index % visualTheme.palette.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Técnico</th>
                          <th className="py-2.5 px-3 text-right">Total Asignados</th>
                          <th className="py-2.5 px-3 text-right">Resueltos</th>
                          <th className="py-2.5 px-3 text-right">En Proceso</th>
                          <th className="py-2.5 px-3 text-right">Pendientes / Otros</th>
                          <th className="py-2.5 px-3 text-right">Tickets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredItems.map((a, idx) => (
                          <tr
                            key={a.name}
                            onClick={() => abrirDetalleConFiltro(a.name)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} cursor-pointer transition-colors`}
                          >
                            <td className="py-2.5 px-3 font-bold">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-bold">{a.name}</td>
                            <td className="py-2.5 px-3 text-right font-black">{a.asignados}</td>
                            <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentResueltos }}>{a.resueltos}</td>
                            <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentEnProceso }}>{a.enProceso}</td>
                            <td className="py-2.5 px-3 text-right font-semibold">{Math.max(0, a.asignados - a.resueltos - a.enProceso)}</td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(a.name); }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                              >
                                Ver tickets
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* 4. DEPENDENCIAS O ÁREAS COMPLETO */}
              {(type === 'dependencias' || type === 'areas') && (
                <div className="overflow-x-auto">
                  {filteredItems.length === 0 ? (
                    <p style={{ color: visualTheme.subColor }} className="text-center py-10 text-sm">Sin datos para mostrar.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2.5 px-3 w-10">#</th>
                          <th className="py-2.5 px-3">{type === 'areas' ? 'Área / Categoría' : 'Dependencia / Sección'}</th>
                          <th className="py-2.5 px-3 w-40">Distribución</th>
                          <th className="py-2.5 px-3 text-right">Total</th>
                          <th className="py-2.5 px-3 text-right">Resueltos</th>
                          <th className="py-2.5 px-3 text-right">En Proceso</th>
                          <th className="py-2.5 px-3 text-right">Urgentes</th>
                          <th className="py-2.5 px-3 text-right">% Res.</th>
                          <th className="py-2.5 px-3 text-right">Tickets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const maxVal = Math.max(...filteredItems.map(i => i.value || 0), 1);
                          return filteredItems.map((item, idx) => {
                            const pctBar = Math.round((item.value / maxVal) * 100);
                            const tasa = item.value ? Math.round((item.resueltos / item.value) * 100) : 0;
                            return (
                              <tr
                                key={item.name}
                                onClick={() => abrirDetalleConFiltro(item.name)}
                                style={{ borderBottom: `1px solid ${borderCol}` }}
                                className={`${rowHover} cursor-pointer transition-colors`}
                              >
                                <td className="py-3 px-3 font-bold">{idx + 1}</td>
                                <td className="py-3 px-3 font-bold text-sm">{item.name}</td>
                                <td className="py-3 px-3">
                                  <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: visualTheme.isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)' }}>
                                    <div className="h-full rounded-full" style={{ width: `${pctBar}%`, background: visualTheme.palette[idx % visualTheme.palette.length] }} />
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-black text-sm">{item.value}</td>
                                <td className="py-3 px-3 text-right font-semibold" style={{ color: visualTheme.accentResueltos }}>{item.resueltos}</td>
                                <td className="py-3 px-3 text-right font-semibold" style={{ color: visualTheme.accentEnProceso }}>{item.enProceso}</td>
                                <td className="py-3 px-3 text-right font-semibold" style={{ color: item.urgentes > 0 ? visualTheme.accentUrgentes : visualTheme.subColor }}>{item.urgentes}</td>
                                <td className="py-3 px-3 text-right font-bold">{tasa}%</td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(item.name); }}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                                  >
                                    Ver tickets
                                  </button>
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* 5. ESTADOS Y PRIORIDADES */}
              {type === 'estados_prioridades' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider mb-3" style={{ color: visualTheme.subColor }}>Por Estado</h4>
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2 px-2">Estado</th>
                          <th className="py-2 px-2 text-right">Cantidad</th>
                          <th className="py-2 px-2 text-right">%</th>
                          <th className="py-2 px-2 text-right">Tickets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(modalState.estados || []).map((e) => (
                          <tr
                            key={e.name}
                            onClick={() => abrirDetalleConFiltro(`Estado: ${e.name}`)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} cursor-pointer transition-colors`}
                          >
                            <td className="py-2.5 px-2 font-bold">{e.name}</td>
                            <td className="py-2.5 px-2 text-right font-black">{e.value}</td>
                            <td className="py-2.5 px-2 text-right">{e.pct}%</td>
                            <td className="py-2.5 px-2 text-right">
                              <button
                                type="button"
                                onClick={(ev) => { ev.stopPropagation(); abrirDetalleConFiltro(`Estado: ${e.name}`); }}
                                className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                              >
                                Ver
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider mb-3" style={{ color: visualTheme.subColor }}>Por Prioridad</h4>
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                          <th className="py-2 px-2">Prioridad</th>
                          <th className="py-2 px-2 text-right">Cantidad</th>
                          <th className="py-2 px-2 text-right">%</th>
                          <th className="py-2 px-2 text-right">Tickets</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(modalState.prioridades || []).map((p) => (
                          <tr
                            key={p.name}
                            onClick={() => abrirDetalleConFiltro(`Prioridad: ${p.name}`)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} cursor-pointer transition-colors`}
                          >
                            <td className="py-2.5 px-2 font-bold">{p.name}</td>
                            <td className="py-2.5 px-2 text-right font-black">{p.value}</td>
                            <td className="py-2.5 px-2 text-right">{p.pct}%</td>
                            <td className="py-2.5 px-2 text-right">
                              <button
                                type="button"
                                onClick={(ev) => { ev.stopPropagation(); abrirDetalleConFiltro(`Prioridad: ${p.name}`); }}
                                className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                              >
                                Ver
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 6. HORARIOS DE MAYOR DEMANDA */}
              {type === 'horarios' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                        <th className="py-2.5 px-3">Franja Horaria</th>
                        <th className="py-2.5 px-3 w-48">Demanda</th>
                        <th className="py-2.5 px-3 text-right">Tickets</th>
                        <th className="py-2.5 px-3 text-right">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const maxH = Math.max(...filteredItems.map(i => i.cantidad || 0), 1);
                        return filteredItems.map(row => (
                          <tr
                            key={row.label}
                            onClick={() => row.cantidad > 0 && abrirDetalleConFiltro(row.rango || row.label)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} ${row.cantidad > 0 ? 'cursor-pointer' : 'opacity-50'}`}
                          >
                            <td className="py-2.5 px-3 font-bold">{row.rango || row.label}</td>
                            <td className="py-2.5 px-3">
                              <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: visualTheme.isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)' }}>
                                <div className="h-full rounded-full" style={{ width: `${Math.round((row.cantidad / maxH) * 100)}%`, background: visualTheme.accentNuevos }} />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-black">{row.cantidad}</td>
                            <td className="py-2.5 px-3 text-right">
                              {row.cantidad > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(row.rango || row.label); }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                                >
                                  Ver tickets
                                </button>
                              )}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 7. DÍAS DE MAYOR ACTIVIDAD */}
              {type === 'dias_actividad' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                        <th className="py-2.5 px-3">Día</th>
                        <th className="py-2.5 px-3 w-48">Actividad</th>
                        <th className="py-2.5 px-3 text-right">Ingresados</th>
                        <th className="py-2.5 px-3 text-right">Resueltos</th>
                        <th className="py-2.5 px-3 text-right">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const maxD = Math.max(...filteredItems.map(i => i.cantidad || 0), 1);
                        return filteredItems.map(row => (
                          <tr
                            key={row.name}
                            onClick={() => row.cantidad > 0 && abrirDetalleConFiltro(row.name)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} ${row.cantidad > 0 ? 'cursor-pointer' : 'opacity-50'}`}
                          >
                            <td className="py-2.5 px-3 font-bold">{row.name}</td>
                            <td className="py-2.5 px-3">
                              <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: visualTheme.isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)' }}>
                                <div className="h-full rounded-full" style={{ width: `${Math.round((row.cantidad / maxD) * 100)}%`, background: visualTheme.accentNuevos }} />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-black">{row.cantidad}</td>
                            <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentResueltos }}>{row.resueltos}</td>
                            <td className="py-2.5 px-3 text-right">
                              {row.cantidad > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(row.name); }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                                >
                                  Ver tickets
                                </button>
                              )}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 8. TIEMPO DE CIERRE POR TICKET */}
              {type === 'tiempo_cierre' && (
                ticketSeleccionado ? (
                  <TicketDetailCard
                    ticket={ticketSeleccionado}
                    contextLabel={title}
                    onBack={() => setTicketSeleccionado(null)}
                    visualTheme={visualTheme}
                    borderCol={borderCol}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    {filteredItems.length === 0 ? (
                      <p style={{ color: visualTheme.subColor }} className="text-center py-10 text-sm">Sin tickets resueltos.</p>
                    ) : (
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Ticket</th>
                            <th className="py-2.5 px-3">Área</th>
                            <th className="py-2.5 px-3">Dependencia</th>
                            <th className="py-2.5 px-3">Prioridad</th>
                            <th className="py-2.5 px-3 text-right">Tiempo de Cierre</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map(item => (
                            <tr
                              key={item.id}
                              onClick={() => item.ticket && setTicketSeleccionado(item.ticket)}
                              style={{ borderBottom: `1px solid ${borderCol}` }}
                              className={`${rowHover} cursor-pointer`}
                            >
                              <td className="py-2.5 px-3 font-bold">#{item.id}</td>
                              <td className="py-2.5 px-3 font-bold max-w-[240px] truncate">{item.name}</td>
                              <td className="py-2.5 px-3">{item.area}</td>
                              <td className="py-2.5 px-3">{item.dependencia}</td>
                              <td className="py-2.5 px-3">{item.prioridad}</td>
                              <td className="py-2.5 px-3 text-right font-black" style={{ color: visualTheme.accentResueltos }}>{item.duracionLabel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )
              )}

              {/* 9. HORAS CONSUMIDAS POR DEPARTAMENTO */}
              {type === 'horas_dependencia' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${borderCol}`, color: visualTheme.subColor }} className="uppercase text-[10px] font-bold">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Departamento / Dependencia</th>
                        <th className="py-2.5 px-3 w-44">Distribución</th>
                        <th className="py-2.5 px-3 text-right">Tickets</th>
                        <th className="py-2.5 px-3 text-right">Horas Invertidas</th>
                        <th className="py-2.5 px-3 text-right">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const maxH = Math.max(...filteredItems.map(i => i.horas || 0), 1);
                        return filteredItems.map((item, idx) => (
                          <tr
                            key={item.name}
                            onClick={() => abrirDetalleConFiltro(item.name)}
                            style={{ borderBottom: `1px solid ${borderCol}` }}
                            className={`${rowHover} cursor-pointer`}
                          >
                            <td className="py-2.5 px-3 font-bold">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-bold text-sm">{item.name}</td>
                            <td className="py-2.5 px-3">
                              <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: visualTheme.isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)' }}>
                                <div className="h-full rounded-full" style={{ width: `${Math.round((item.horas / maxH) * 100)}%`, background: visualTheme.palette[idx % visualTheme.palette.length] }} />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold">{item.tickets}</td>
                            <td className="py-2.5 px-3 text-right font-black" style={{ color: visualTheme.accentNuevos }}>{item.horas} hs</td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); abrirDetalleConFiltro(item.name); }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#065E94]/10 text-[#065E94] dark:bg-cyan-500/15 dark:text-cyan-400 hover:opacity-80 cursor-pointer"
                              >
                                Ver tickets
                              </button>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 10. LISTADO DE TICKETS (DESDE KPI CARDS) */}
              {type === 'tickets' && (
                ticketSeleccionado ? (
                  <TicketDetailCard
                    ticket={ticketSeleccionado}
                    contextLabel={title}
                    onBack={() => setTicketSeleccionado(null)}
                    visualTheme={visualTheme}
                    borderCol={borderCol}
                  />
                ) : (
                  <TicketListTable
                    tickets={filteredItems}
                    onSelectTicket={setTicketSeleccionado}
                    emptyMessage="No hay tickets que coincidan."
                    visualTheme={visualTheme}
                    borderCol={borderCol}
                    rowHover={rowHover}
                  />
                )
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

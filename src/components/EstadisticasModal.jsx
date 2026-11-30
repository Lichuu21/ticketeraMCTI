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

export default function EstadisticasModal({ modalState, onClose, visualTheme, themeMode, periodoLabel }) {
  const [busqueda, setBusqueda] = useState('');

  const modalBg = visualTheme.isLight ? '#ffffff' : themeMode === 'blue' ? '#0f172a' : '#111827';
  const borderCol = visualTheme.isLight ? 'rgba(226, 232, 240, 0.9)' : 'rgba(255, 255, 255, 0.1)';
  const rowHover = visualTheme.isLight ? 'hover:bg-slate-50' : 'hover:bg-white/5';
  const inputBg = visualTheme.isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400'
    : 'bg-white/5 border-white/10 text-white placeholder-slate-400';

  const q = busqueda.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    if (!modalState) return [];
    const items = modalState.items || [];
    if (!q) return items;
    if (modalState.type === 'tickets') {
      return items.filter(t =>
        (t.titulo || '').toLowerCase().includes(q) ||
        (t.area || '').toLowerCase().includes(q) ||
        (t.seccion_solicitante || '').toLowerCase().includes(q) ||
        (t.solicitante || '').toLowerCase().includes(q) ||
        (t.responsable || '').toLowerCase().includes(q) ||
        (t.estado || '').toLowerCase().includes(q) ||
        (t.prioridad || '').toLowerCase().includes(q) ||
        String(t.id || '').includes(q)
      );
    }
    return items.filter(item => (item.name || item.label || '').toLowerCase().includes(q));
  }, [modalState, q]);

  if (!modalState) return null;

  const { type, title, subtitle, chartData, chartKind, xKey } = modalState;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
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
              {subtitle || periodoLabel} • {filteredItems.length} {type === 'tickets' ? 'tickets' : 'registros'}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ border: `1px solid ${borderCol}`, color: visualTheme.subColor }}
            className="w-9 h-9 rounded-xl flex items-center justify-center hover:opacity-80 transition-opacity shrink-0 cursor-pointer"
            title="Cerrar"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Buscador */}
        {type !== 'flujo' && (
          <div className="px-6 pt-4 pb-2 shrink-0">
            <div className="relative">
              <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                placeholder={type === 'tickets' ? 'Buscar por título, área, dependencia, responsable, estado...' : 'Buscar...'}
                className={`w-full pl-10 pr-4 py-2 rounded-xl text-sm border outline-none transition-all ${inputBg}`}
              />
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 custom-scrollbar space-y-5">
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
                      <Tooltip />
                      <Legend iconType="circle" iconSize={8} />
                      <Area type="monotone" dataKey="cantidad" name="Creados" stroke={visualTheme.accentNuevos} fill={visualTheme.accentNuevos} fillOpacity={0.2} strokeWidth={3} />
                      <Area type="monotone" dataKey="resueltos" name="Resueltos" stroke={visualTheme.accentResueltos} fill={visualTheme.accentResueltos} fillOpacity={0.2} strokeWidth={3} />
                    </AreaChart>
                  ) : (
                    <BarChart data={chartData} margin={{ left: -10, right: 10, top: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={visualTheme.gridColor} vertical={false} />
                      <XAxis dataKey={xKey} tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: visualTheme.axisColor, fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip />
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
                          <tr key={a.name} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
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
                      <Tooltip />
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
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((a, idx) => (
                      <tr key={a.name} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
                        <td className="py-2.5 px-3 font-bold">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold">{a.name}</td>
                        <td className="py-2.5 px-3 text-right font-black">{a.asignados}</td>
                        <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentResueltos }}>{a.resueltos}</td>
                        <td className="py-2.5 px-3 text-right font-semibold" style={{ color: visualTheme.accentEnProceso }}>{a.enProceso}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{Math.max(0, a.asignados - a.resueltos - a.enProceso)}</td>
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
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const maxVal = Math.max(...filteredItems.map(i => i.value || 0), 1);
                      return filteredItems.map((item, idx) => {
                        const pctBar = Math.round((item.value / maxVal) * 100);
                        const tasa = item.value ? Math.round((item.resueltos / item.value) * 100) : 0;
                        return (
                          <tr key={item.name} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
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
                    </tr>
                  </thead>
                  <tbody>
                    {(modalState.estados || []).map((e) => (
                      <tr key={e.name} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
                        <td className="py-2.5 px-2 font-bold">{e.name}</td>
                        <td className="py-2.5 px-2 text-right font-black">{e.value}</td>
                        <td className="py-2.5 px-2 text-right">{e.pct}%</td>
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
                    </tr>
                  </thead>
                  <tbody>
                    {(modalState.prioridades || []).map((p) => (
                      <tr key={p.name} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
                        <td className="py-2.5 px-2 font-bold">{p.name}</td>
                        <td className="py-2.5 px-2 text-right font-black">{p.value}</td>
                        <td className="py-2.5 px-2 text-right">{p.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. LISTADO DE TICKETS (DESDE KPI CARDS) */}
          {type === 'tickets' && (
            <div className="overflow-x-auto">
              {filteredItems.length === 0 ? (
                <p style={{ color: visualTheme.subColor }} className="text-center py-10 text-sm">No hay tickets que coincidan.</p>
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
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map(t => {
                      const pStyle = PRIORITY_BADGE[t.prioridad] || DEFAULT_BADGE;
                      const sStyle = STATE_BADGE[t.estado] || DEFAULT_BADGE;
                      return (
                        <tr key={t.id} style={{ borderBottom: `1px solid ${borderCol}` }} className={rowHover}>
                          <td className="py-2.5 px-2 whitespace-nowrap" style={{ color: visualTheme.subColor }}>{formatFechaCorta(t.fecha_creacion)}</td>
                          <td className="py-2.5 px-2 font-bold max-w-[240px] truncate" title={t.titulo}>{t.titulo}</td>
                          <td className="py-2.5 px-2 whitespace-nowrap">{t.area || '—'}</td>
                          <td className="py-2.5 px-2 max-w-[160px] truncate" title={t.seccion_solicitante}>{t.seccion_solicitante || '—'}</td>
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
                          <td className="py-2.5 px-2 max-w-[160px] truncate" title={t.responsable}>{t.responsable || 'Sin asignar'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


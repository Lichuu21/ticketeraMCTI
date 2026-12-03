export const ARG_TIMEZONE = 'America/Argentina/Buenos_Aires';

/**
 * Formatea fecha y hora en formato compacto: "24 sept 2026, 12:06"
 */
export function formatFechaHora(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-ES', {
    timeZone: ARG_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

/**
 * Formatea fecha corta con hora: "2/12/2026 08:49"
 */
export function formatFechaHoraLarga(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const fecha = d.toLocaleDateString('es-AR', {
    timeZone: ARG_TIMEZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric'
  });
  const hora = d.toLocaleTimeString('es-AR', {
    timeZone: ARG_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return `${fecha} ${hora}`;
}

/**
 * Formatea fecha corta: "24/09/2026"
 */
export function formatFechaCorta(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', {
    timeZone: ARG_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

/**
 * Formatea fecha estándar: "24/9/2026"
 */
export function formatFecha(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', {
    timeZone: ARG_TIMEZONE
  });
}

export function formatMinutosLegibles(totalMin) {
  const mins = Math.max(0, Math.round(totalMin || 0));
  if (mins < 1) return 'menos de 1 minuto';
  if (mins < 60) return mins === 1 ? '1 minuto' : `${mins} minutos`;
  const totalHoras = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (totalHoras < 24) {
    return remMins > 0 ? `${totalHoras}h ${remMins}m` : `${totalHoras}h`;
  }
  const dias = Math.floor(totalHoras / 24);
  const horas = totalHoras % 24;
  if (horas > 0 && remMins > 0) return `${dias}d ${horas}h ${remMins}m`;
  if (horas > 0) return `${dias}d ${horas}h`;
  return `${dias}d`;
}

/**
 * Calcula y formatea el tiempo transcurrido desde fechaInicio hasta ahora: "2h 15m", "1d 4h 10m", "18 minutos"
 */
export function formatDuracionDesde(fechaInicio) {
  if (!fechaInicio) return '';
  const start = new Date(fechaInicio).getTime();
  if (isNaN(start)) return '';
  return formatMinutosLegibles((Date.now() - start) / 60000);
}

/**
 * Calcula el tiempo neto de resolución descontando los períodos en que el ticket estuvo en columnas "En espera".
 */
export function calcularTiempoResolucionNeto(fechaInicio, comentarios = []) {
  if (!fechaInicio) return { netMin: 0, pausaMin: 0, label: '' };
  const startMs = new Date(fechaInicio).getTime();
  if (isNaN(startMs)) return { netMin: 0, pausaMin: 0, label: '' };
  const nowMs = Date.now();

  const ordenados = [...(comentarios || [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  let pausaMs = 0;
  let pausaInicio = null;
  const esColEspera = (nombre) => (nombre || '').toLowerCase().includes('espera');

  for (const c of ordenados) {
    const txt = c?.texto || '';
    const ts = new Date(c.created_at).getTime();
    if (isNaN(ts) || ts < startMs) continue;

    let destino = null;
    const matchMove = txt.match(/Ticket movido de "([^"]+)" a "([^"]+)"/i);
    if (matchMove) {
      destino = matchMove[2];
    } else {
      const matchEdit = txt.match(/Columna:\s*(.+?)\s*➔\s*(.+)/i);
      if (matchEdit) destino = matchEdit[2].trim();
    }

    if (destino) {
      if (esColEspera(destino)) {
        if (pausaInicio === null) pausaInicio = ts;
      } else if (pausaInicio !== null) {
        pausaMs += Math.max(0, ts - pausaInicio);
        pausaInicio = null;
      }
    }
  }

  if (pausaInicio !== null) {
    pausaMs += Math.max(0, nowMs - pausaInicio);
  }

  const netMs = Math.max(0, (nowMs - startMs) - pausaMs);
  const netMin = Math.round(netMs / 60000);
  const pausaMin = Math.round(pausaMs / 60000);
  return {
    netMin,
    pausaMin,
    label: formatMinutosLegibles(netMin),
  };
}

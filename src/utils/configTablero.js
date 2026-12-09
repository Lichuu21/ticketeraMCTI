/**
 * Helper to encode/decode invisible config in board descriptions.
 * We use this to avoid altering the database schema for custom board configurations.
 */

const CONFIG_PREFIX = '<!-- CONFIG:';
const CONFIG_SUFFIX = '-->';

export const DEFAULT_AREAS = ['Soporte', 'Redes', 'Desarrollo'];

export function parseTableroConfig(descripcion) {
    if (!descripcion) return { text: '', config: { req_com: [] } };
    
    const startIndex = descripcion.indexOf(CONFIG_PREFIX);
    if (startIndex === -1) {
        // Legacy boards default to requiring comment for Resuelto
        return { text: descripcion, config: { req_com: ['Resuelto'] } };
    }

    const text = descripcion.substring(0, startIndex).trimEnd();
    const endIndex = descripcion.indexOf(CONFIG_SUFFIX, startIndex);
    if (endIndex === -1) {
        return { text: descripcion, config: { req_com: ['Resuelto'] } };
    }
    const configStr = descripcion.substring(startIndex + CONFIG_PREFIX.length, endIndex).trim();
    
    let config = { req_com: [] };
    try {
        config = JSON.parse(configStr);
    } catch (e) {
        console.error('Error parsing tablero config:', e);
    }
    
    return { text, config };
}

export function buildTableroConfig(text, config) {
    const cleanText = text ? text.replace(/<!-- CONFIG:.*?-->/gs, '').trimEnd() : '';
    return `${cleanText}\n\n${CONFIG_PREFIX}${JSON.stringify(config || {})}${CONFIG_SUFFIX}`;
}

/**
 * Resolves the direction/template metadata for a board.
 * Legacy boards or boards with es_informatica !== false default to Informática - Delegación III.
 */
export function getTableroDireccion(tableroOrDescripcion) {
    const desc = typeof tableroOrDescripcion === 'string'
        ? tableroOrDescripcion
        : tableroOrDescripcion?.descripcion;
    const { config } = parseTableroConfig(desc);
    const esInformatica = config?.es_informatica !== false;
    const customName = (config?.nombre_direccion || '').trim();

    if (esInformatica || !customName) {
        return {
            esInformatica: true,
            nombreCompleto: 'Dirección de Informática — Delegación III',
            nombreCorto: 'Dir. de Informática',
            tituloSistema: 'Sistema de Control de Tickets Informáticos — CTI',
            textoSistemaMail: 'soporte técnico',
            textoPlataformaMail: 'gestión de soporte técnico',
            asuntoSolicitud: 'Notificación de Soporte Técnico',
            tituloReporte: 'REPORTE ESTADÍSTICO CTI — DIRECCIÓN DE INFORMÁTICA',
        };
    }

    return {
        esInformatica: false,
        nombreCompleto: customName,
        nombreCorto: customName,
        tituloSistema: `Sistema de Gestión de Tickets — ${customName}`,
        textoSistemaMail: 'gestión de tickets',
        textoPlataformaMail: 'gestión de tickets',
        asuntoSolicitud: `Notificación de ${customName}`,
        tituloReporte: `REPORTE ESTADÍSTICO — ${customName.toUpperCase()}`,
    };
}

/**
 * Resolves the list of ticket areas configured for a board.
 * Legacy boards or boards without custom areas default to DEFAULT_AREAS.
 */
export function getTableroAreas(tableroOrDescripcion) {
    const desc = typeof tableroOrDescripcion === 'string'
        ? tableroOrDescripcion
        : tableroOrDescripcion?.descripcion;
    const { config } = parseTableroConfig(desc);
    if (Array.isArray(config?.areas) && config.areas.length > 0) {
        const cleaned = config.areas.map(a => String(a).trim()).filter(Boolean);
        if (cleaned.length > 0) return cleaned;
    }
    return [...DEFAULT_AREAS];
}

/**
 * Resolves the optional list of saved dependencies/sections configured for a board.
 */
export function getTableroDependencias(tableroOrDescripcion) {
    const desc = typeof tableroOrDescripcion === 'string'
        ? tableroOrDescripcion
        : tableroOrDescripcion?.descripcion;
    const { config } = parseTableroConfig(desc);
    if (Array.isArray(config?.dependencias)) {
        return config.dependencias.map(d => String(d).trim()).filter(Boolean);
    }
    return [];
}

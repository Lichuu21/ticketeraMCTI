import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, arrayMove, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import GestionUsuariosGlobal from '../components/GestionUsuariosGlobal';
import ModalHerramientasComplementarias from '../components/ModalHerramientasComplementarias';
import { parseTableroConfig, buildTableroConfig, DEFAULT_AREAS } from '../utils/configTablero';
import { APP_VERSION, LAST_UPDATE } from '../version';
import api from '../api';

export default function Dashboard() {
  const [tableros, setTableros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [tableroEditando, setTableroEditando] = useState(null);
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevaDesc, setNuevaDesc] = useState('');
  const [nuevoTipo, setNuevoTipo] = useState('Trabajo');
  const [nuevoColumnas, setNuevoColumnas] = useState(['Solicitud', 'En proceso', 'En espera', 'Resuelto']);
  const [reqComentarios, setReqComentarios] = useState(['Resuelto']);
  const [colInicial, setColInicial] = useState('');
  const [colorTablero, setColorTablero] = useState('#065E94');
  const [esInformatica, setEsInformatica] = useState(true);
  const [nombreDireccion, setNombreDireccion] = useState('');
  const [areasTablero, setAreasTablero] = useState([...DEFAULT_AREAS]);
  const [nuevaAreaInput, setNuevaAreaInput] = useState('');
  const [dependenciasTablero, setDependenciasTablero] = useState([]);
  const [nuevaDependenciaInput, setNuevaDependenciaInput] = useState('');
  const [wizardStep, setWizardStep] = useState(1);
  const [usuariosGlobales, setUsuariosGlobales] = useState([]);
  const [miembrosSeleccionados, setMiembrosSeleccionados] = useState([]); // [{ usuario_id, rol_en_tablero }]
  const [miembrosIniciales, setMiembrosIniciales] = useState([]);
  const [busquedaMiembro, setBusquedaMiembro] = useState('');
  const [cargandoMiembros, setCargandoMiembros] = useState(false);
  const [guardandoTablero, setGuardandoTablero] = useState(false);
  const [draggedColIndex, setDraggedColIndex] = useState(null);
  const [columnaAEliminar, setColumnaAEliminar] = useState(null);
  const columnasEndRef = useRef(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [modalPerfilOpen, setModalPerfilOpen] = useState(false);
  const [modalMandatorioOpen, setModalMandatorioOpen] = useState(false);
  const [tienePasswordDefault, setTienePasswordDefault] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ nueva: '', confirmar: '' });
  const [cambiandoReq, setCambiandoReq] = useState(false);
  const [usuarioPerfil, setUsuarioPerfil] = useState(null);
  const [notificacionesPorTablero, setNotificacionesPorTablero] = useState({});
  const [modalUsuariosOpen, setModalUsuariosOpen] = useState(false);
  const [modalHerramientasOpen, setModalHerramientasOpen] = useState(false);

  useEffect(() => {
    // Limpiar estilos globales de wallpaper o temas oscuros aplicados por el Kanban
    document.documentElement.classList.remove('dark', 'theme-blue', 'theme-dark', 'theme-wallpaper');
    document.body.style.backgroundImage = '';
    document.body.style.backgroundSize = '';
    document.body.style.backgroundPosition = '';
    document.body.style.backgroundAttachment = '';

    cargarTableros();
  }, [user]);

  useEffect(() => {
    if (user?.id) {
      const cargarPerfil = async () => {
        const { data } = await api.usuarios.getById(user.id);
        if (data) {
          setUsuarioPerfil(data);
          if (data.debe_cambiar_password) {
            setTienePasswordDefault(true);
            setModalMandatorioOpen(true);
          } else {
            setTienePasswordDefault(false);
          }
        }
      };
      cargarPerfil();
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const cargarNotificaciones = async () => {
      const { data: notifs } = await api.notificaciones.getUnread();

      if (notifs && notifs.length > 0) {
        const ticketIds = notifs.map(n => n.ticket_id).filter(Boolean);
        if (ticketIds.length === 0) {
          setNotificacionesPorTablero({});
          return;
        }

        const ticketResults = await Promise.all(
          ticketIds.map(id => api.tickets.getById(id))
        );
        const ticketsData = ticketResults
          .filter(r => r.data)
          .map(r => r.data);

        if (ticketsData) {
          const counts = {};
          notifs.forEach(notif => {
            const ticket = ticketsData.find(t => t.id === notif.ticket_id);
            if (ticket && ticket.tablero_id) {
              counts[ticket.tablero_id] = (counts[ticket.tablero_id] || 0) + 1;
            }
          });
          setNotificacionesPorTablero(counts);
        }
      } else {
        setNotificacionesPorTablero({});
      }
    };

    cargarNotificaciones();

    const interval = setInterval(() => {
      cargarNotificaciones();
    }, 30000);

    return () => clearInterval(interval);
  }, [user]);

  const handleCambiarPassword = async (e) => {
    e.preventDefault();
    if (passwordForm.nueva !== passwordForm.confirmar) {
      alert("Las contraseñas nuevas no coinciden.");
      return;
    }
    setCambiandoReq(true);
    const { error } = await api.auth.updateUser({
      password: passwordForm.nueva
    });
    setCambiandoReq(false);
    if (error) {
      alert(`Error al cambiar contraseña: ${error.message}`);
    } else {
      setTienePasswordDefault(false);
      sessionStorage.setItem('has_pwd_warning_' + user?.id, '0');
      alert("Contraseña cambiada exitosamente.");
      setPasswordForm({ nueva: '', confirmar: '' });
      setModalPerfilOpen(false);
      setModalMandatorioOpen(false);
    }
  };

  const getInicial = (nombre) => {
    if (!nombre) return '?';
    const parts = nombre.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }
    return parts[0].substring(0, 2).toUpperCase();
  };

  const cargarTableros = async () => {
    if (!user) return;
    setLoading(true);

    const { data: tablerosData, error: errT } = await api.tableros.getByUsuario();

    if (errT) {
      console.error('Error cargando tableros:', errT);
      setTableros([]);
    } else {
      const savedOrder = JSON.parse(localStorage.getItem(`ordenTableros_${user.id}`) || '[]');
      let sortedTableros = [...(tablerosData || [])];

      if (savedOrder.length > 0) {
        sortedTableros.sort((a, b) => {
          const indexA = savedOrder.indexOf(a.id);
          const indexB = savedOrder.indexOf(b.id);
          if (indexA === -1 && indexB === -1) return 0;
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
        });
      }

      for (const t of sortedTableros) {
        const { data: latestTickets } = await api.tickets.getByTablero(t.id);
        if (latestTickets && latestTickets.length > 0) {
          const actTicket = new Date(latestTickets[0].fecha_creacion);
          const actTablero = new Date(t.created_at);
          t.last_activity = actTicket > actTablero ? latestTickets[0].fecha_creacion : t.created_at;
        } else {
          t.last_activity = t.created_at;
        }
      }

      setTableros(sortedTableros);
    }
    setLoading(false);
  };

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setTableros((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);

        const newItems = arrayMove(items, oldIndex, newIndex);
        localStorage.setItem(`ordenTableros_${user.id}`, JSON.stringify(newItems.map(t => t.id)));
        return newItems;
      });
    }
  };

  const cargarUsuariosYMiembros = async (tableroId = null) => {
    setCargandoMiembros(true);
    try {
      const [usersRes, memRes] = await Promise.all([
        usuariosGlobales.length > 0 ? Promise.resolve({ data: usuariosGlobales }) : api.usuarios.getAll('nombre'),
        tableroId ? api.tableroUsuarios.getByTablero(tableroId) : Promise.resolve({ data: null }),
      ]);
      if (usersRes?.data) {
        setUsuariosGlobales(usersRes.data);
      }
      if (tableroId && Array.isArray(memRes?.data)) {
        const mapped = memRes.data.map(m => ({
          usuario_id: m.usuario_id || m.usuario?.id || m.usuario,
          rol_en_tablero: m.rol_en_tablero || 'Miembro',
        })).filter(m => m.usuario_id != null);
        setMiembrosSeleccionados(mapped);
        setMiembrosIniciales(mapped);
      } else {
        const creatorEntry = user?.id ? [{ usuario_id: user.id, rol_en_tablero: 'Administrador' }] : [];
        setMiembrosSeleccionados(creatorEntry);
        setMiembrosIniciales([]);
      }
    } finally {
      setCargandoMiembros(false);
    }
  };

  const abrirModalCreacion = () => {
    setTableroEditando(null);
    setNuevoNombre('');
    setNuevaDesc('');
    setNuevoTipo('Trabajo');
    setNuevoColumnas(['Solicitud', 'En proceso', 'En espera', 'Resuelto']);
    setReqComentarios([]);
    setColInicial('Solicitud');
    setColorTablero('#065E94');
    setEsInformatica(true);
    setNombreDireccion('');
    setAreasTablero([...DEFAULT_AREAS]);
    setNuevaAreaInput('');
    setDependenciasTablero([]);
    setNuevaDependenciaInput('');
    setWizardStep(1);
    setBusquedaMiembro('');
    setColumnaAEliminar(null);
    setModalOpen(true);
    cargarUsuariosYMiembros(null);
  };

  const esAdminDeTablero = (tablero) => {
    if (!user || !tablero) return false;
    if (user.is_superuser || usuarioPerfil?.is_superuser) return true;
    if (String(tablero.creador_id || tablero.creador) === String(user.id)) return true;
    if (tablero.rol_en_tablero === 'Administrador') return true;
    return false;
  };

  const abrirModalEdicion = (tablero) => {
    if (!esAdminDeTablero(tablero)) {
      alert("Solo el administrador del tablero puede editarlo.");
      return;
    }
    const parsed = parseTableroConfig(tablero.descripcion);
    const cols = tablero.columnas && tablero.columnas.length > 0 ? [...tablero.columnas] : ['Solicitud', 'En proceso', 'En espera', 'Resuelto'];
    setTableroEditando(tablero);
    setNuevoNombre(tablero.nombre);
    setNuevaDesc(parsed.text);
    setNuevoTipo(tablero.tipo || 'Trabajo');
    setNuevoColumnas(cols);
    setReqComentarios(parsed.config?.req_com || []);
    setColInicial(parsed.config?.col_inicial || cols[0] || 'Solicitud');
    setColorTablero(parsed.config?.color || getRandomColor(tablero.nombre));
    setEsInformatica(parsed.config?.es_informatica !== false);
    setNombreDireccion(parsed.config?.nombre_direccion || '');
    const cfgAreas = Array.isArray(parsed.config?.areas) && parsed.config.areas.length > 0
      ? parsed.config.areas
      : DEFAULT_AREAS;
    setAreasTablero([...cfgAreas]);
    setNuevaAreaInput('');
    setDependenciasTablero(Array.isArray(parsed.config?.dependencias) ? [...parsed.config.dependencias] : []);
    setNuevaDependenciaInput('');
    setWizardStep(1);
    setBusquedaMiembro('');
    setColumnaAEliminar(null);
    setModalOpen(true);
    cargarUsuariosYMiembros(tablero.id);
  };

  const validarPaso1 = () => {
    if (!nuevoNombre.trim()) {
      alert("Debes ingresar un nombre para el tablero.");
      return false;
    }
    if (!esInformatica && !nombreDireccion.trim()) {
      alert("Debes ingresar el nombre de la dirección.");
      return false;
    }
    const columnasFinales = nuevoColumnas.filter(c => c.trim() !== '');
    if (columnasFinales.length === 0) {
      alert("Debes definir al menos una columna.");
      return false;
    }
    return true;
  };

  const validarPaso2 = () => {
    const areasFinales = areasTablero.map(a => a.trim()).filter(Boolean);
    if (nuevoTipo !== 'Personal' && areasFinales.length === 0) {
      alert("Debes definir al menos un área para el tablero.");
      return false;
    }
    return true;
  };

  const sincronizarMiembrosTablero = async (targetTableroId, esCreacion) => {
    if (!targetTableroId) return;
    if (esCreacion) {
      const extras = miembrosSeleccionados.filter(m => String(m.usuario_id) !== String(user?.id));
      await Promise.allSettled(
        extras.map(m => api.tableroUsuarios.addMember({
          tablero_id: targetTableroId,
          usuario_id: m.usuario_id,
          rol_en_tablero: m.rol_en_tablero || 'Miembro',
        }))
      );
      return;
    }

    const inicialesMap = new Map(miembrosIniciales.map(m => [String(m.usuario_id), m]));
    const actualesMap = new Map(miembrosSeleccionados.map(m => [String(m.usuario_id), m]));

    const ops = [];
    for (const [uid, m] of actualesMap.entries()) {
      const prev = inicialesMap.get(uid);
      if (!prev) {
        ops.push(api.tableroUsuarios.addMember({
          tablero_id: targetTableroId,
          usuario_id: m.usuario_id,
          rol_en_tablero: m.rol_en_tablero || 'Miembro',
        }));
      } else if (prev.rol_en_tablero !== m.rol_en_tablero) {
        ops.push(api.tableroUsuarios.updateRole(targetTableroId, m.usuario_id, m.rol_en_tablero));
      }
    }
    for (const [uid, prev] of inicialesMap.entries()) {
      if (!actualesMap.has(uid)) {
        ops.push(api.tableroUsuarios.removeMember(targetTableroId, prev.usuario_id));
      }
    }
    if (ops.length > 0) {
      await Promise.allSettled(ops);
    }
  };

  const handleGuardarTablero = async (e) => {
    e.preventDefault();
    if (guardandoTablero) return;

    if (!validarPaso1()) {
      setWizardStep(1);
      return;
    }
    if (!validarPaso2()) {
      setWizardStep(2);
      return;
    }

    const columnasFinales = nuevoColumnas.filter(c => c.trim() !== '');
    const areasFinales = areasTablero.map(a => a.trim()).filter(Boolean);
    const dependenciasFinales = dependenciasTablero.map(d => d.trim()).filter(Boolean);
    const validReqCom = reqComentarios.filter(rc => columnasFinales.includes(rc));
    const selectedColInicial = (colInicial && columnasFinales.includes(colInicial)) ? colInicial : columnasFinales[0];
    const descEncoded = buildTableroConfig(nuevaDesc.trim(), {
      req_com: validReqCom,
      col_inicial: selectedColInicial,
      color: colorTablero,
      es_informatica: esInformatica,
      nombre_direccion: esInformatica ? '' : nombreDireccion.trim(),
      areas: areasFinales,
      dependencias: dependenciasFinales
    });

    setGuardandoTablero(true);
    try {
      if (tableroEditando) {
        if (!esAdminDeTablero(tableroEditando)) {
          alert("Solo el administrador del tablero puede modificar este tablero.");
          return;
        }
        const viejas = tableroEditando.columnas || ['Solicitud', 'En proceso', 'En espera', 'Resuelto'];

        const { error: errUpdate } = await api.tableros.update(
          tableroEditando.id,
          { nombre: nuevoNombre.trim(), descripcion: descEncoded, tipo: nuevoTipo, columnas: columnasFinales }
        );

        if (errUpdate) {
          alert("Error al actualizar tablero");
          return;
        }

        if (viejas.length === columnasFinales.length) {
          for (let i = 0; i < viejas.length; i++) {
            const oldName = viejas[i];
            const newName = columnasFinales[i];
            if (oldName !== newName && !columnasFinales.includes(oldName) && !viejas.includes(newName)) {
              await api.tickets.renameColumn(tableroEditando.id, oldName, newName);
            }
          }
        }

        const { data: lostTickets } = await api.tickets.getByTablero(tableroEditando.id);
        if (lostTickets) {
          const orphans = lostTickets.filter(t => !columnasFinales.includes(t.estado));
          if (orphans.length > 0) {
            await api.tickets.moveOrphanTickets(
              tableroEditando.id,
              orphans.map(t => t.id),
              columnasFinales[0]
            );
          }
        }

        await sincronizarMiembrosTablero(tableroEditando.id, false);
      } else {
        const { data: newBoard, error: errInsert } = await api.tableros.create(
          {
            nombre: nuevoNombre.trim(),
            descripcion: descEncoded,
            creador_id: user.id,
            tipo: nuevoTipo,
            columnas: columnasFinales
          }
        );

        if (errInsert) {
          alert("Error al crear tablero: " + (errInsert.message || 'Error inesperado'));
          return;
        }

        if (newBoard?.id) {
          await sincronizarMiembrosTablero(newBoard.id, true);
        }
      }

      setModalOpen(false);
      setTableroEditando(null);
      setNuevoNombre('');
      setNuevaDesc('');
      setNuevoTipo('Trabajo');
      setWizardStep(1);
      cargarTableros();
    } finally {
      setGuardandoTablero(false);
    }
  };

  const handleEliminarTablero = async (tableroId) => {
    const t = tableros.find(item => item.id === tableroId) || tableroEditando;
    if (t && !esAdminDeTablero(t)) {
      alert("Solo el administrador del tablero puede eliminarlo.");
      return;
    }
    if (window.confirm('¿Estás seguro de que quieres eliminar este tablero? Esta acción no se puede deshacer y se perderán todos los tickets y datos asociados.')) {
      const { error } = await api.tableros.delete(tableroId);

      if (error) {
        alert("Error al eliminar el tablero: " + (error.message || error.error || "Sin permiso"));
      } else {
        setModalOpen(false);
        setTableroEditando(null);
        cargarTableros();
      }
    }
  };

  const getRandomColor = (str) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = hash % 360;
    return `hsl(${hue}, 70%, 40%)`; // Colores elegantes
  };

  const tablerosTrabajo = tableros.filter(t => t.tipo !== 'Personal');
  const tablerosPersonales = tableros.filter(t => t.tipo === 'Personal');

  return (
    <div className="h-screen overflow-y-auto p-6 sm:p-12 bg-slate-50 dark:bg-black transition-colors duration-300 font-sans">
      <div className="max-w-6xl mx-auto">
        <header className="flex justify-between items-center mb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5 sm:gap-4">
            <div
              className="h-12 sm:h-18 w-10 sm:w-14 bg-[#065E94] dark:bg-white shrink-0 transition-colors duration-300"
              style={{
                maskImage: 'url(/logo-pba.png)',
                maskSize: 'contain',
                maskRepeat: 'no-repeat',
                maskPosition: 'center',
                WebkitMaskImage: 'url(/logo-pba.png)',
                WebkitMaskSize: 'contain',
                WebkitMaskRepeat: 'no-repeat',
                WebkitMaskPosition: 'center',
              }}
              title="Provincia de Buenos Aires"
            />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight whitespace-nowrap">Tus Tableros</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setModalHerramientasOpen(true)}
              className="flex items-center gap-2 px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-sm font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 dark:hover:bg-emerald-800/40 border border-emerald-200 dark:border-emerald-700/50 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
              title="Herramientas Complementarias (Importar / Exportar Excel, Atajos)"
            >
              <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
              </svg>
              <span className="hidden sm:inline">Herramientas</span>
            </button>

            {(usuarioPerfil?.is_superuser || user?.is_superuser || usuarioPerfil?.roles_detalle?.some(r => {
              const perms = r?.permisos && typeof r.permisos === 'object' ? r.permisos : {};
              if ('gestion_usuarios_global' in perms) return !!perms.gestion_usuarios_global;
              return (r?.nombre || '').toLowerCase() === 'administrador';
            })) && (
              <button
                onClick={() => setModalUsuariosOpen(true)}
                className="flex items-center gap-2 px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-sm font-bold text-[#065E94] dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-800/40 border border-blue-200 dark:border-blue-700/50 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
                title="Gestión de Usuarios"
              >
                <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
                <span className="hidden md:inline">Gestión de Usuarios</span>
              </button>
            )}

            <button
              onClick={() => setModalPerfilOpen(true)}
              className="w-10 h-10 rounded-full flex shrink-0 items-center justify-center bg-gradient-to-br from-blue-100 to-white dark:from-white/10 dark:to-white/5 border border-blue-200 dark:border-white/10 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 relative group overflow-hidden"
              title="Ver perfil y configuración"
            >
              <div className="text-[#065E94] dark:text-neutral-300 font-extrabold text-sm group-hover:scale-110 transition-transform">
                {getInicial([usuarioPerfil?.nombre, usuarioPerfil?.apellido].filter(Boolean).join(' ') || user?.email)}
              </div>
            </button>
          </div>
        </header>

        {/* Mensaje de bienvenida estilo IA */}
        {(() => {
          const hora = new Date().getHours();
          const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
          const nombre = (usuarioPerfil?.nombre || user?.nombre || user?.email?.split('@')[0] || '').trim();
          const totalNotifs = Object.values(notificacionesPorTablero).reduce((acc, n) => acc + n, 0);
          return (
            <div className="mb-5 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl bg-gradient-to-r from-[#065E94]/[0.07] via-cyan-500/[0.06] to-indigo-500/[0.07] dark:from-[#065E94]/20 dark:via-cyan-950/30 dark:to-indigo-950/20 border border-[#065E94]/15 dark:border-cyan-500/20 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-800 dark:text-white leading-snug">
                  {saludo}{nombre ? `, ` : ''}
                  {nombre && (
                    <span className="bg-gradient-to-r from-[#065E94] via-cyan-600 to-indigo-600 dark:from-cyan-300 dark:to-blue-400 bg-clip-text text-transparent">
                      {nombre}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-300 font-medium mt-0.5">
                  {totalNotifs > 0
                    ? `Tenés ${totalNotifs} ${totalNotifs === 1 ? 'notificación sin ver' : 'notificaciones sin ver'} · ¿En qué trabajamos hoy?`
                    : '¿En qué trabajamos hoy?'}
                </p>
              </div>
              <button
                onClick={abrirModalCreacion}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#065E94] to-[#043d63] hover:from-[#0773b5] hover:to-[#065E94] shadow-[0_6px_15px_-3px_rgba(6,94,148,0.4)] hover:shadow-[0_10px_20px_-3px_rgba(6,94,148,0.5)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                Nuevo Tablero
              </button>
            </div>
          );
        })()}

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <div className="w-10 h-10 border-4 border-[#065E94]/30 border-t-[#065E94] rounded-full animate-spin"></div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            {tableros.length === 0 ? (
              <div className="bg-white dark:bg-[#112240] p-12 rounded-3xl border border-slate-200 dark:border-white/10 text-center shadow-sm">
                <div className="w-16 h-16 mx-auto bg-slate-100 dark:bg-black/30 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                </div>
                <h3 className="text-xl font-bold text-slate-700 dark:text-white mb-2">No tienes tableros</h3>
                <p className="text-slate-500 dark:text-slate-400 mb-6">Aún no eres miembro de ningún tablero o no has creado ninguno.</p>
                <button onClick={abrirModalCreacion} className="text-[#065E94] dark:text-blue-400 font-bold hover:underline">Crear el primer tablero</button>
              </div>
            ) : (
              <div className="space-y-12">
                {tablerosTrabajo.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
                      <svg className="w-6 h-6 text-[#065E94]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                      Tableros de Trabajo
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                      <SortableContext items={tablerosTrabajo.map(t => t.id)} strategy={rectSortingStrategy}>
                        {tablerosTrabajo.map(tablero => (
                          <SortableTablero
                            key={tablero.id}
                            tablero={tablero}
                            getRandomColor={getRandomColor}
                            navigate={navigate}
                            abrirModalEdicion={abrirModalEdicion}
                            notificacionesCount={notificacionesPorTablero[tablero.id] || 0}
                            canEdit={esAdminDeTablero(tablero)}
                          />
                        ))}
                      </SortableContext>
                    </div>
                  </div>
                )}

                {tablerosPersonales.length > 0 && (
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
                      <svg className="w-6 h-6 text-[#065E94]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      Mis Notas Personales
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                      <SortableContext items={tablerosPersonales.map(t => t.id)} strategy={rectSortingStrategy}>
                        {tablerosPersonales.map(tablero => (
                          <SortableTablero
                            key={tablero.id}
                            tablero={tablero}
                            getRandomColor={getRandomColor}
                            navigate={navigate}
                            abrirModalEdicion={abrirModalEdicion}
                            notificacionesCount={notificacionesPorTablero[tablero.id] || 0}
                            canEdit={esAdminDeTablero(tablero)}
                          />
                        ))}
                      </SortableContext>
                    </div>
                  </div>
                )}
              </div>
            )}
          </DndContext>
        )}
      </div>

      {/* Modal Crear Tablero */}
      <div
        className={`fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all duration-300 ${modalOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'}`}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            setModalOpen(false);
          }
        }}
      >
        <div className={`bg-white dark:bg-[var(--bg-secondary)] text-slate-800 dark:text-white rounded-3xl shadow-2xl w-full max-w-2xl border border-slate-100 dark:border-[var(--border-accent)] transform transition-all duration-300 max-h-[90vh] flex flex-col overflow-hidden ${modalOpen ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}>
          {/* Header fijo */}
          <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-slate-100 dark:border-white/10 shrink-0 space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-800 dark:text-white">{tableroEditando ? 'Editar Tablero' : 'Nuevo Tablero'}</h2>
                <p className="text-xs text-slate-400 dark:text-neutral-400 font-medium mt-0.5">
                  {wizardStep === 1 && 'Paso 1 de 3 — Datos básicos, dirección y columnas'}
                  {wizardStep === 2 && 'Paso 2 de 3 — Destino inicial de tickets y áreas'}
                  {wizardStep === 3 && 'Paso 3 de 3 — Integrantes y permisos en el tablero'}
                </p>
              </div>
              <div className="flex gap-2">
                {tableroEditando && esAdminDeTablero(tableroEditando) && (
                  <button type="button" onClick={() => handleEliminarTablero(tableroEditando.id)} className="text-red-400 hover:text-red-600 dark:hover:text-red-400 p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer" title="Eliminar tablero">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </button>
                )}
                <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>

            {/* Stepper */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { num: 1, label: 'General y Columnas' },
                { num: 2, label: 'Tickets y Áreas' },
                { num: 3, label: 'Integrantes' },
              ].map((s) => {
                const active = wizardStep === s.num;
                const done = wizardStep > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => {
                      if (s.num === 1) {
                        setWizardStep(1);
                      } else if (s.num === 2) {
                        if (validarPaso1()) setWizardStep(2);
                      } else if (s.num === 3) {
                        if (validarPaso1() && validarPaso2()) setWizardStep(3);
                      }
                    }}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#065E94] bg-blue-50/90 dark:bg-[#065E94]/25 text-[#065E94] dark:text-blue-300 shadow-xs'
                        : done
                          ? 'border-emerald-500/40 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-white/10 text-slate-400 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#065E94] text-white'
                        : done
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}>
                      {done ? '✓' : s.num}
                    </span>
                    <span className="text-xs font-bold truncate">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={(e) => e.preventDefault()} className="flex flex-col flex-1 min-h-0">
            {/* Cuerpo scrolleable */}
            <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-5 custom-scrollbar space-y-5">
              {/* PASO 1: General, Dirección, Color y Columnas */}
              {wizardStep === 1 && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">Nombre del Tablero</label>
                      <input
                        required
                        type="text"
                        autoFocus
                        value={nuevoNombre}
                        onChange={e => setNuevoNombre(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white caret-[#065E94] dark:caret-blue-400 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        placeholder="Ej. Soporte técnico"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">Tipo de Tablero</label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setNuevoTipo('Trabajo')}
                          className={`p-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${nuevoTipo === 'Trabajo' ? 'border-[#065E94] bg-blue-50 dark:bg-[#065E94]/20 text-[#065E94] dark:text-blue-400' : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'}`}
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                          Trabajo
                        </button>
                        <button
                          type="button"
                          onClick={() => setNuevoTipo('Personal')}
                          className={`p-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${nuevoTipo === 'Personal' ? 'border-[#065E94] bg-blue-50 dark:bg-[#065E94]/20 text-[#065E94] dark:text-blue-400' : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'}`}
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          Personal
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">Dirección del Tablero</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setEsInformatica(true)}
                        className={`p-2.5 rounded-xl border-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${esInformatica ? 'border-[#065E94] bg-blue-50 dark:bg-[#065E94]/20 text-[#065E94] dark:text-blue-400' : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'}`}
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                        Informática
                      </button>
                      <button
                        type="button"
                        onClick={() => setEsInformatica(false)}
                        className={`p-2.5 rounded-xl border-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${!esInformatica ? 'border-[#065E94] bg-blue-50 dark:bg-[#065E94]/20 text-[#065E94] dark:text-blue-400' : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'}`}
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                        Otra Dirección
                      </button>
                    </div>
                    {!esInformatica && (
                      <div className="mt-2.5">
                        <input
                          required
                          type="text"
                          value={nombreDireccion}
                          onChange={e => setNombreDireccion(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white caret-[#065E94] dark:caret-blue-400 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500"
                          placeholder="Ej. Dirección de Personal, Contaduría..."
                        />
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                          Este nombre se usará en las plantillas de mails, notificaciones y reportes estadísticos.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2">Descripción (Opcional)</label>
                      <textarea
                        value={nuevaDesc}
                        onChange={e => setNuevaDesc(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white caret-[#065E94] dark:caret-blue-400 rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all resize-none h-20 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        placeholder="¿De qué trata este tablero?"
                      />
                    </div>
                    <div className="sm:col-span-5 p-3.5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-black/20 space-y-2.5">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        Color de Portada
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {[
                          { name: 'Rojo (Primario)', value: '#dc2626' },
                          { name: 'Azul (Primario)', value: '#2563eb' },
                          { name: 'Amarillo (Primario)', value: '#eab308' },
                          { name: 'Verde', value: '#16a34a' },
                          { name: 'Naranja', value: '#ea580c' },
                          { name: 'Violeta', value: '#9333ea' },
                          { name: 'Azul PBA', value: '#065E94' },
                          { name: 'Gris Oscuro', value: '#334155' }
                        ].map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setColorTablero(c.value)}
                            className={`w-6 h-6 rounded-full transition-all duration-200 transform cursor-pointer relative ${colorTablero === c.value
                              ? 'scale-125 ring-2 ring-offset-2 ring-[#065E94] dark:ring-blue-400 dark:ring-offset-slate-900 shadow-md z-10'
                              : 'hover:scale-110 opacity-85 hover:opacity-100'
                              }`}
                            style={{ backgroundColor: c.value }}
                            title={c.name}
                          />
                        ))}
                        <div className="relative flex items-center shrink-0">
                          <input
                            type="color"
                            value={colorTablero || '#065E94'}
                            onChange={(e) => setColorTablero(e.target.value)}
                            className="w-6 h-6 rounded-full border-0 p-0 cursor-pointer opacity-0 absolute inset-0 z-10"
                            title="Elegir color personalizado"
                          />
                          <div
                            className="w-6 h-6 rounded-full border-2 border-dashed border-slate-400 dark:border-white/40 flex items-center justify-center transition-transform hover:scale-110 shadow-xs"
                            style={{ backgroundColor: colorTablero }}
                            title="Color personalizado"
                          >
                            <svg className="w-3 h-3 text-white drop-shadow-md" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" />
                            </svg>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 dark:border-white/10 pt-4">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-3">Columnas del Tablero</label>
                    <div className="space-y-2 mb-3">
                      {nuevoColumnas.map((col, idx) => (
                        <div
                          key={idx}
                          draggable
                          onDragStart={(e) => {
                            if (e.target.tagName === 'INPUT' || e.target.closest('input')) {
                              e.preventDefault();
                              return;
                            }
                            setDraggedColIndex(idx);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnter={(e) => {
                            e.preventDefault();
                            if (draggedColIndex !== null && draggedColIndex !== idx) {
                              const updated = [...nuevoColumnas];
                              const [moved] = updated.splice(draggedColIndex, 1);
                              updated.splice(idx, 0, moved);
                              setNuevoColumnas(updated);
                              setDraggedColIndex(idx);
                            }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedColIndex(null);
                          }}
                          className={`flex flex-col gap-1.5 border rounded-xl p-2.5 bg-white dark:bg-white/5 transition-all duration-200 ease-out ${draggedColIndex === idx
                            ? 'scale-[1.02] border-[#065E94] dark:border-blue-400 bg-blue-50/80 dark:bg-blue-500/20 shadow-md ring-2 ring-[#065E94]/30'
                            : 'border-slate-200/80 dark:border-white/10 shadow-sm hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <div
                              className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-[#065E94] dark:hover:text-blue-400 rounded transition-colors shrink-0"
                              title="Arrastra para reordenar esta columna"
                            >
                              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M8 6h.01M8 12h.01M8 18h.01M16 6h.01M16 12h.01M16 18h.01" />
                              </svg>
                            </div>

                            <div className="flex flex-col gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  if (idx > 0) {
                                    const updated = [...nuevoColumnas];
                                    const [moved] = updated.splice(idx, 1);
                                    updated.splice(idx - 1, 0, moved);
                                    setNuevoColumnas(updated);
                                  }
                                }}
                                className="p-0.5 text-slate-400 hover:text-[#065E94] dark:hover:text-blue-400 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                                title="Subir columna"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 15l7-7 7 7" /></svg>
                              </button>
                              <button
                                type="button"
                                disabled={idx === nuevoColumnas.length - 1}
                                onClick={() => {
                                  if (idx < nuevoColumnas.length - 1) {
                                    const updated = [...nuevoColumnas];
                                    const [moved] = updated.splice(idx, 1);
                                    updated.splice(idx + 1, 0, moved);
                                    setNuevoColumnas(updated);
                                  }
                                }}
                                className="p-0.5 text-slate-400 hover:text-[#065E94] dark:hover:text-blue-400 disabled:opacity-20 disabled:cursor-not-allowed transition-colors"
                                title="Bajar columna"
                              >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" /></svg>
                              </button>
                            </div>

                            <div className="flex-1 relative">
                              <input
                                type="text"
                                value={col}
                                draggable={false}
                                onDragStart={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                onChange={(e) => {
                                  const newColName = e.target.value;
                                  const cols = [...nuevoColumnas];
                                  const oldColName = cols[idx];
                                  cols[idx] = newColName;
                                  setNuevoColumnas(cols);
                                  if (reqComentarios.includes(oldColName)) {
                                    setReqComentarios(reqComentarios.map(c => c === oldColName ? newColName : c));
                                  }
                                  if (colInicial === oldColName) {
                                    setColInicial(newColName);
                                  }
                                }}
                                placeholder={`Columna ${idx + 1}`}
                                className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white caret-[#065E94] dark:caret-blue-400 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all cursor-text select-text placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                required
                              />
                            </div>

                            {nuevoColumnas.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setColumnaAEliminar({ index: idx, nombre: col });
                                }}
                                className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar columna"
                              >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                              </button>
                            )}
                          </div>

                          <label className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer pl-9">
                            <input
                              type="checkbox"
                              checked={reqComentarios.includes(col) && col.trim() !== ''}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setReqComentarios([...reqComentarios, col]);
                                } else {
                                  setReqComentarios(reqComentarios.filter(c => c !== col));
                                }
                              }}
                              disabled={col.trim() === ''}
                              className="w-3.5 h-3.5 rounded border-slate-300 text-[#065E94] focus:ring-[#065E94] dark:bg-black/30 dark:border-white/10"
                            />
                            Exigir comentario al mover ticket aquí
                          </label>
                        </div>
                      ))}
                      <div ref={columnasEndRef} />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNuevoColumnas([...nuevoColumnas, 'Nueva Columna']);
                        setTimeout(() => {
                          columnasEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }, 50);
                      }}
                      className="w-full py-2.5 border-2 border-dashed border-slate-300 dark:border-white/20 text-slate-500 dark:text-slate-400 hover:border-[#065E94] hover:text-[#065E94] dark:hover:border-blue-400 dark:hover:text-blue-400 font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                      Añadir Columna
                    </button>
                  </div>
                </>
              )}

              {/* PASO 2: Destino de Tickets y Áreas */}
              {wizardStep === 2 && (
                <>
                  {/* Configuración Destino de Tickets */}
                  <div className="p-5 rounded-2xl border border-blue-200/90 dark:border-blue-500/20 bg-blue-50/40 dark:bg-blue-950/20 space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-[#065E94] text-white rounded-xl shrink-0 shadow-sm">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                          Configuración Destino de Tickets
                        </h3>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                          Los tickets nuevos irán automáticamente a la columna <span className="font-extrabold text-[#065E94] dark:text-blue-400 font-mono bg-white dark:bg-black/40 px-2 py-0.5 rounded-md border border-blue-200/80 dark:border-white/10">"{colInicial || (nuevoColumnas.find(c => c.trim() !== '') || 'Solicitud')}"</span>.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Columna Destino por Defecto
                      </label>
                      <div className="relative">
                        <select
                          value={colInicial || (nuevoColumnas.find(c => c.trim() !== '') || '')}
                          onChange={(e) => setColInicial(e.target.value)}
                          className="w-full appearance-none bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 hover:border-[#065E94] dark:hover:border-blue-400 text-slate-800 dark:text-white font-bold text-sm rounded-xl px-4 py-3 pr-10 focus:ring-2 focus:ring-[#065E94]/40 focus:border-[#065E94] outline-none transition-all shadow-xs cursor-pointer"
                        >
                          {nuevoColumnas.filter(c => c.trim() !== '').map((col, i) => (
                            <option key={i} value={col} className="font-bold py-2">
                              Columna {i + 1}: {col}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3.5 pointer-events-none text-slate-400 dark:text-neutral-400">
                          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Áreas y Categorías del Tablero */}
                  <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/60 dark:bg-black/20 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                          Áreas y Categorías del Tablero
                        </label>
                        <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-0.5">
                          Opciones disponibles al crear o editar tickets en este tablero.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAreasTablero([...DEFAULT_AREAS])}
                        className="text-xs font-bold text-[#065E94] dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                      >
                        Restablecer
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {areasTablero.map((area) => (
                        <span
                          key={area}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 dark:bg-[#065E94]/25 text-[#065E94] dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30"
                        >
                          {area}
                          <button
                            type="button"
                            onClick={() => {
                              if (areasTablero.length <= 1) return;
                              setAreasTablero(areasTablero.filter(a => a !== area));
                            }}
                            disabled={areasTablero.length <= 1}
                            className="hover:text-red-500 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            title={areasTablero.length <= 1 ? 'Debe haber al menos un área' : `Quitar ${area}`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={nuevaAreaInput}
                        onChange={e => setNuevaAreaInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = nuevaAreaInput.trim();
                            if (val && !areasTablero.some(a => a.toLowerCase() === val.toLowerCase())) {
                              setAreasTablero([...areasTablero, val]);
                              setNuevaAreaInput('');
                            }
                          }
                        }}
                        className="flex-1 min-w-0 bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none placeholder:text-slate-400"
                        placeholder="Nueva área o categoría (ej. Infraestructura, Sillas...)"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = nuevaAreaInput.trim();
                          if (val && !areasTablero.some(a => a.toLowerCase() === val.toLowerCase())) {
                            setAreasTablero([...areasTablero, val]);
                            setNuevaAreaInput('');
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#065E94] hover:bg-[#0773b5] text-white transition-colors shrink-0 cursor-pointer"
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>

                  {/* Dependencias y Secciones (Opcional) */}
                  <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/60 dark:bg-black/20 space-y-3.5">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                        Dependencias y Secciones (Opcional)
                      </label>
                      <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-0.5">
                        Guardá dependencias frecuentes para elegirlas rápido al cargar un ticket (igual se podrá escribir cualquier otra).
                      </p>
                    </div>
                    {dependenciasTablero.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {dependenciasTablero.map((dep) => (
                          <span
                            key={dep}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
                          >
                            {dep}
                            <button
                              type="button"
                              onClick={() => setDependenciasTablero(dependenciasTablero.filter(d => d !== dep))}
                              className="hover:text-red-500 cursor-pointer transition-colors"
                              title={`Quitar ${dep}`}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={nuevaDependenciaInput}
                        onChange={e => setNuevaDependenciaInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const val = nuevaDependenciaInput.trim();
                            if (val && !dependenciasTablero.some(d => d.toLowerCase() === val.toLowerCase())) {
                              setDependenciasTablero([...dependenciasTablero, val]);
                              setNuevaDependenciaInput('');
                            }
                          }
                        }}
                        className="flex-1 min-w-0 bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white rounded-xl px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none placeholder:text-slate-400"
                        placeholder="Nueva dependencia o sección (ej. Compras, RRHH...)"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = nuevaDependenciaInput.trim();
                          if (val && !dependenciasTablero.some(d => d.toLowerCase() === val.toLowerCase())) {
                            setDependenciasTablero([...dependenciasTablero, val]);
                            setNuevaDependenciaInput('');
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#065E94] hover:bg-[#0773b5] text-white transition-colors shrink-0 cursor-pointer"
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>

                  {tableroEditando && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-amber-50/70 dark:bg-amber-950/20 p-3.5 rounded-xl border border-amber-200/70 dark:border-amber-900/30">
                      <strong className="text-amber-600 dark:text-amber-400">Nota de Seguridad:</strong> Si eliminas una columna que tiene tickets, estos pasarán automáticamente a la primera columna. Al cambiar el nombre de una columna, los tickets se conservan en su lugar.
                    </p>
                  )}
                </>
              )}

              {/* PASO 3: Integrantes del Tablero */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  {/* Buscador para agregar personas */}
                  <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-black/20 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                          Agregar personas al tablero
                        </h3>
                        <p className="text-[11px] text-slate-400 dark:text-slate-400 mt-0.5">
                          Busca usuarios del sistema para sumarlos como miembros o administradores.
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#065E94]/10 text-[#065E94] dark:bg-blue-500/20 dark:text-blue-300">
                        {miembrosSeleccionados.length} {miembrosSeleccionados.length === 1 ? 'integrante' : 'integrantes'}
                      </span>
                    </div>

                    <div className="relative">
                      <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      <input
                        type="text"
                        value={busquedaMiembro}
                        onChange={e => setBusquedaMiembro(e.target.value)}
                        placeholder="Buscar por nombre, apellido, email o dependencia..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#065E94]/50 placeholder:text-slate-400"
                      />
                    </div>

                    {cargandoMiembros ? (
                      <p className="text-xs text-slate-400 py-3 text-center">Cargando usuarios...</p>
                    ) : (
                      (() => {
                        const q = busquedaMiembro.trim().toLowerCase();
                        const yaIds = new Set(miembrosSeleccionados.map(m => String(m.usuario_id)));
                        const disponibles = usuariosGlobales.filter(u => {
                          if (yaIds.has(String(u.id))) return false;
                          if (!q) return true;
                          const nombre = `${u.nombre || ''} ${u.apellido || ''}`.toLowerCase();
                          return nombre.includes(q) || (u.email || '').toLowerCase().includes(q) || (u.dependencia || '').toLowerCase().includes(q);
                        });
                        const mostrados = disponibles.slice(0, 6);
                        if (disponibles.length === 0) {
                          return (
                            <p className="text-xs text-slate-400 py-2 text-center">
                              {q ? 'No se encontraron usuarios disponibles con esa búsqueda.' : 'Todos los usuarios ya están agregados al tablero.'}
                            </p>
                          );
                        }
                        return (
                          <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar pr-1">
                            {mostrados.map(u => {
                              const fullName = `${u.nombre || ''} ${u.apellido || ''}`.trim() || u.email;
                              return (
                                <div key={u.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{fullName}</p>
                                    <p className="text-[11px] text-slate-400 truncate">
                                      {u.email}{u.dependencia ? ` · ${u.dependencia}` : ''}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setMiembrosSeleccionados([...miembrosSeleccionados, { usuario_id: u.id, rol_en_tablero: 'Miembro' }])}
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#065E94] hover:bg-[#0773b5] text-white transition-colors shrink-0 cursor-pointer"
                                  >
                                    + Agregar
                                  </button>
                                </div>
                              );
                            })}
                            {disponibles.length > 6 && (
                              <p className="text-[11px] text-slate-400 text-center pt-1">
                                Mostrando 6 de {disponibles.length} disponibles. Escribí para filtrar.
                              </p>
                            )}
                          </div>
                        );
                      })()
                    )}
                  </div>

                  {/* Lista de integrantes actuales */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
                      Integrantes seleccionados
                    </label>
                    {miembrosSeleccionados.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
                        No hay integrantes seleccionados todavía.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                        {miembrosSeleccionados.map(m => {
                          const u = usuariosGlobales.find(usr => String(usr.id) === String(m.usuario_id));
                          const fullName = u ? (`${u.nombre || ''} ${u.apellido || ''}`.trim() || u.email) : `Usuario #${m.usuario_id}`;
                          const creadorId = tableroEditando ? (tableroEditando.creador_id || tableroEditando.creador) : user?.id;
                          const esProtegido = String(m.usuario_id) === String(creadorId) || String(m.usuario_id) === String(user?.id);
                          return (
                            <div key={m.usuario_id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                  {fullName} {String(m.usuario_id) === String(user?.id) && <span className="text-[10px] text-[#065E94] dark:text-blue-400 font-extrabold">(Vos)</span>}
                                </p>
                                {u?.email && <p className="text-[11px] text-slate-400 truncate">{u.email}</p>}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <select
                                  value={m.rol_en_tablero}
                                  disabled={esProtegido}
                                  onChange={e => setMiembrosSeleccionados(miembrosSeleccionados.map(item =>
                                    String(item.usuario_id) === String(m.usuario_id)
                                      ? { ...item, rol_en_tablero: e.target.value }
                                      : item
                                  ))}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-white outline-none disabled:opacity-60 cursor-pointer"
                                >
                                  <option value="Miembro">Miembro</option>
                                  <option value="Administrador">Administrador</option>
                                </select>
                                {!esProtegido && (
                                  <button
                                    type="button"
                                    onClick={() => setMiembrosSeleccionados(miembrosSeleccionados.filter(item => String(item.usuario_id) !== String(m.usuario_id)))}
                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                                    title="Quitar del tablero"
                                  >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer fijo con navegación */}
            <div className="px-6 sm:px-8 py-4 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60 dark:bg-black/20">
              <div>
                {wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep(wizardStep - 1)}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    ← Anterior
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                {tableroEditando && wizardStep < 3 && (
                  <button
                    key="wizard-save-early"
                    type="button"
                    onClick={handleGuardarTablero}
                    disabled={guardandoTablero}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-[#065E94] text-[#065E94] dark:border-blue-400 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {guardandoTablero ? 'Guardando...' : 'Guardar Cambios'}
                  </button>
                )}
                {wizardStep < 3 ? (
                  <button
                    key="wizard-next"
                    type="button"
                    onClick={() => {
                      if (wizardStep === 1 && validarPaso1()) setWizardStep(2);
                      else if (wizardStep === 2 && validarPaso2()) setWizardStep(3);
                    }}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#065E94] to-[#043d63] hover:from-[#0773b5] hover:to-[#065E94] transition-all shadow-md cursor-pointer"
                  >
                    Siguiente →
                  </button>
                ) : (
                  <button
                    key="wizard-submit"
                    type="button"
                    onClick={handleGuardarTablero}
                    disabled={guardandoTablero}
                    className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-gradient-to-r from-[#065E94] to-[#043d63] hover:from-[#0773b5] hover:to-[#065E94] transition-all shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {guardandoTablero ? 'Guardando...' : (tableroEditando ? 'Guardar Cambios' : 'Crear Tablero')}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Modal Confirmación de Eliminación de Columna */}
      {columnaAEliminar && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center z-[70] p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#112240] rounded-3xl p-6 sm:p-7 max-w-sm w-full border border-slate-100 dark:border-white/10 shadow-2xl space-y-4 text-center transform scale-100 animate-in zoom-in-95 duration-200">
            <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center border border-red-200 dark:border-red-900/50 shadow-xs">
              <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-white">¿Eliminar columna?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed px-2">
                ¿Estás seguro de que deseas eliminar la columna <span className="font-extrabold text-slate-800 dark:text-white font-mono bg-slate-100 dark:bg-black/40 px-2 py-0.5 rounded border border-slate-200 dark:border-white/10">"{columnaAEliminar.nombre}"</span>?
              </p>
              {tableroEditando && (
                <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 pt-1 leading-snug">
                  Los tickets que contenga esta columna se moverán automáticamente a la primera columna al guardar los cambios.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setColumnaAEliminar(null)}
                className="py-3 rounded-xl font-extrabold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 transition-all text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = columnaAEliminar.index;
                  const col = columnaAEliminar.nombre;
                  const updatedCols = nuevoColumnas.filter((_, i) => i !== idx);
                  setNuevoColumnas(updatedCols);
                  setReqComentarios(reqComentarios.filter(c => c !== col));
                  if (colInicial === col) {
                    setColInicial(updatedCols[0] || 'Solicitud');
                  }
                  setColumnaAEliminar(null);
                }}
                className="py-3 rounded-xl font-extrabold text-white bg-red-600 hover:bg-red-700 transition-all shadow-md text-xs cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal - Perfil y Contraseña */}
      <div className={`fixed inset-0 bg-slate-900/20 dark:bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 transition-all duration-300 ${modalPerfilOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'}`} onClick={(e) => { if (e.target === e.currentTarget) setModalPerfilOpen(false) }}>
        <div className={`bg-white/90 dark:bg-[#112240] backdrop-blur-2xl dark:backdrop-blur-none rounded-[32px] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] dark:shadow-none w-full max-w-md p-6 md:p-8 border border-white/60 dark:border-white/10 transform transition-all duration-300 ${modalPerfilOpen ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}>
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white bg-clip-text text-transparent bg-gradient-to-r from-[#065E94] to-[#043d63] dark:from-[#2a83bd] dark:to-[#4ea8de]">
              Mi Perfil
            </h2>
            <button onClick={() => setModalPerfilOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors bg-slate-100 dark:bg-black/20 p-2 rounded-full">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>

          <div className="bg-slate-50 dark:bg-black/20 p-5 rounded-2xl border border-slate-100 dark:border-white/5 mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-blue-100 dark:bg-white/10 text-[#065E94] dark:text-white text-xl font-bold flex items-center justify-center shadow-inner shrink-0">
                {getInicial([usuarioPerfil?.nombre, usuarioPerfil?.apellido].filter(Boolean).join(' ') || user?.email)}
              </div>
              <div className="flex flex-col truncate">
                <span className="text-lg font-bold text-slate-800 dark:text-white truncate" title={`${usuarioPerfil?.nombre || ''} ${usuarioPerfil?.apellido || ''}`}>
                  {usuarioPerfil?.nombre || ''} {usuarioPerfil?.apellido || ''}
                </span>
                <span className="text-sm text-slate-500 dark:text-neutral-400 truncate" title={user?.email}>{user?.email}</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(usuarioPerfil?.roles_detalle || []).map(rol => (
                    <span key={rol.id} className="text-[10px] uppercase font-bold text-[#065E94] dark:text-blue-400 tracking-wider bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded-md border border-blue-100/50 dark:border-blue-800/50">{rol.nombre}</span>
                  ))}
                  {(!usuarioPerfil?.roles_detalle || usuarioPerfil.roles_detalle.length === 0) && (
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-md">Sin roles</span>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs text-slate-400 dark:text-neutral-500 select-none">
              <span className="font-medium text-slate-500 dark:text-neutral-400">Version</span>
              <span className="font-semibold text-slate-600 dark:text-neutral-300">v{APP_VERSION} ({LAST_UPDATE})</span>
            </div>
          </div>

          {/* Acceso a Herramientas Complementarias */}
          <div className="mb-6">
            <button
              type="button"
              onClick={() => {
                setModalPerfilOpen(false);
                setModalHerramientasOpen(true);
              }}
              className="w-full p-3.5 rounded-2xl text-left bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 hover:from-emerald-100 hover:to-teal-100 dark:hover:from-emerald-900/40 dark:hover:to-teal-900/30 border border-emerald-200/80 dark:border-emerald-700/50 transition-all flex items-center justify-between group shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30 group-hover:scale-105 transition-transform">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                  </svg>
                </div>
                <div>
                  <div className="font-bold text-slate-800 dark:text-white text-sm">Herramientas Complementarias</div>
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Exportar e importar tickets en Excel</div>
                </div>
              </div>
              <div className="text-emerald-600 dark:text-emerald-400 p-1.5 rounded-lg group-hover:translate-x-0.5 transition-transform">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          </div>

          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-3 border-b border-slate-200 dark:border-white/10 pb-2 flex items-center justify-between">
            <span className="flex items-center gap-2">Cambiar Contraseña</span>
          </h3>
          <form onSubmit={handleCambiarPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest mb-1.5">Nueva Contraseña</label>
              <input required minLength={6} type="password" value={passwordForm.nueva} onChange={e => setPasswordForm({ ...passwordForm, nueva: e.target.value })} className="w-full bg-white border border-slate-200 dark:border-white/10 dark:bg-black/20 dark:text-white rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all" placeholder="Mínimo 6 caracteres" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-widest mb-1.5">Confirmar Nueva Contraseña</label>
              <input required minLength={6} type="password" value={passwordForm.confirmar} onChange={e => setPasswordForm({ ...passwordForm, confirmar: e.target.value })} className="w-full bg-white border border-slate-200 dark:border-white/10 dark:bg-black/20 dark:text-white rounded-xl p-3 text-sm focus:ring-2 focus:ring-[#065E94]/50 outline-none transition-all" placeholder="Repite la nueva contraseña" />
            </div>
            <button type="submit" disabled={cambiandoReq} className="w-full py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[#065E94] to-[#043d63] hover:from-[#054b77] hover:to-[#032e4b] shadow-[0_4px_15px_-3px_rgba(6,94,148,0.2)] dark:shadow-none transition-all hover:-translate-y-0.5 mt-2 disabled:opacity-50">
              {cambiandoReq ? 'Guardando...' : 'Actualizar Contraseña'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10">
            <button
              onClick={logout}
              className="w-full py-3 rounded-xl text-sm font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/10 hover:bg-red-100 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2 border border-red-100 dark:border-red-900/30"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
              Cerrar Sesión
            </button>
          </div>
        </div>
      </div>

      {/* Modal - Cambio de Contraseña Obligatorio (Bloqueante) */}
      {modalMandatorioOpen && (
        <div className="fixed inset-0 bg-slate-900/60 dark:bg-black/90 backdrop-blur-xl flex items-center justify-center z-[1000] p-4 animate-in fade-in duration-500">
          <div className="bg-white/95 dark:bg-[#112240] rounded-[32px] shadow-[0_30px_100px_-20px_rgba(0,0,0,0.5)] w-full max-w-md p-10 border border-white dark:border-white/5 transform animate-in zoom-in-95 duration-500">
            <div className="text-center mb-8">
              <div className="w-20 h-20 bg-amber-100 dark:bg-amber-500/20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner border border-amber-200 dark:border-amber-500/30">
                <svg className="w-10 h-10 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002-2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h2 className="text-3xl font-extrabold text-slate-800 dark:text-white mb-3 tracking-tight">Acceso Seguro Requerido</h2>
              <p className="text-slate-500 dark:text-neutral-400 leading-relaxed text-sm">
                Detectamos que aún usas la contraseña predeterminada. Por seguridad, <span className="font-bold text-slate-700 dark:text-slate-200">debes cambiarla ahora</span> para poder acceder a tus tableros.
              </p>
            </div>

            <form onSubmit={handleCambiarPassword} className="space-y-5">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 dark:text-neutral-500 uppercase tracking-[0.2em] mb-2 px-1">Nueva Contraseña</label>
                <input
                  required
                  minLength={6}
                  autoFocus
                  type="password"
                  value={passwordForm.nueva}
                  onChange={e => setPasswordForm({ ...passwordForm, nueva: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 dark:text-white rounded-2xl p-4 text-sm focus:ring-4 focus:ring-[#065E94]/20 outline-none transition-all shadow-sm"
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 dark:text-neutral-500 uppercase tracking-[0.2em] mb-2 px-1">Confirmar Contraseña</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={passwordForm.confirmar}
                  onChange={e => setPasswordForm({ ...passwordForm, confirmar: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 dark:text-white rounded-2xl p-4 text-sm focus:ring-4 focus:ring-[#065E94]/20 outline-none transition-all shadow-sm"
                  placeholder="Repite la contraseña"
                />
              </div>

              <div className="pt-4 space-y-3">
                <button
                  type="submit"
                  disabled={cambiandoReq}
                  className="w-full py-4 rounded-2xl text-base font-bold text-white bg-gradient-to-r from-[#065E94] to-[#043d63] hover:from-[#054b77] hover:to-[#032e4b] shadow-xl shadow-[#065E94]/30 dark:shadow-none transition-all hover:-translate-y-1 active:scale-95 disabled:opacity-50"
                >
                  {cambiandoReq ? 'Guardando cambios...' : 'Actualizar y Entrar'}
                </button>

                <button
                  type="button"
                  onClick={logout}
                  className="w-full py-3 text-sm font-bold text-slate-400 hover:text-red-500 transition-colors"
                >
                  Salir y cerrar sesión
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GestionUsuariosGlobal
        isOpen={modalUsuariosOpen}
        onClose={() => setModalUsuariosOpen(false)}
        currentUser={usuarioPerfil || user}
      />

      <ModalHerramientasComplementarias
        isOpen={modalHerramientasOpen}
        onClose={() => setModalHerramientasOpen(false)}
        tableros={tableros}
        onDataUpdated={cargarTableros}
      />

      <CalendarioFlotante />
    </div>
  );
}

function TimeAgo({ date }) {
  const [str, setStr] = useState('');

  useEffect(() => {
    const update = () => {
      if (!date) return;
      const d = new Date(date);
      const now = new Date();
      const seconds = Math.floor((now - d) / 1000);
      if (seconds < 60) setStr('hace un momento');
      else if (seconds < 3600) setStr(`hace ${Math.floor(seconds / 60)} min`);
      else if (seconds < 86400) setStr(`hace ${Math.floor(seconds / 3600)} hr`);
      else setStr(`hace ${Math.floor(seconds / 86400)} días`);
    };
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [date]);

  return <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{str ? `Actividad: ${str}` : ''}</span>;
}

function SortableTablero({ tablero, getRandomColor, navigate, abrirModalEdicion, notificacionesCount = 0, canEdit = false }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tablero.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 1,
  };

  const parsedBoardConfig = parseTableroConfig(tablero.descripcion);
  const bannerColor = parsedBoardConfig.config?.color || getRandomColor(tablero.nombre);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group bg-white dark:bg-[#112240] rounded-[24px] overflow-hidden border border-slate-200 dark:border-white/5 shadow-sm hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] dark:hover:shadow-none transition-all duration-300 text-left flex flex-col h-32 relative block w-full select-none cursor-pointer touch-manipulation ${isDragging ? 'shadow-2xl scale-105 ring-2 ring-[#065E94] opacity-90' : 'hover:-translate-y-1'}`}
      {...attributes}
      {...listeners}
      onClick={() => navigate(`/tablero/${tablero.id}`)}
    >
      {canEdit && (
        <button
          onPointerDown={(e) => { e.stopPropagation(); }}
          onClick={(e) => { e.stopPropagation(); e.preventDefault(); abrirModalEdicion(tablero); }}
          className="absolute top-2 right-2 z-20 p-1.5 text-white bg-black/40 hover:bg-black/70 rounded-full transition-all backdrop-blur-sm opacity-90 hover:opacity-100 hover:scale-110 shadow-md"
          title="Editar tablero"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
        </button>
      )}
      <div className="h-10 w-full shrink-0 relative transition-opacity group-hover:opacity-90" style={{ backgroundColor: bannerColor }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
        {notificacionesCount > 0 && (
          <div className="absolute top-1.5 left-2 z-30 flex items-center gap-1.5 bg-rose-500 text-white pl-1.5 pr-2 py-1 rounded-full shadow-lg"
            style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.4), 0 0 0 2px rgba(255,255,255,0.4)' }}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
            <span className="font-black text-xs leading-none">
              {notificacionesCount > 9 ? '9+' : notificacionesCount} nuevo{notificacionesCount > 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>
      <div className="p-3 px-4 flex-1 flex flex-col justify-between z-10 bg-white dark:bg-[#112240]">
        <div>
          <h3 className="text-[16px] font-bold text-slate-800 dark:text-white leading-tight mb-0.5 truncate">{tablero.nombre}</h3>
          {parseTableroConfig(tablero.descripcion).text && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{parseTableroConfig(tablero.descripcion).text}</p>
          )}
        </div>
        <div className="mt-1">
          <TimeAgo date={tablero.last_activity} />
        </div>
      </div>
    </div>
  );
}

const MESES_CAL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_CORTO_CAL = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS_CAL = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const FERIADOS_ESPECIALES = {
  // 2026
  '2026-12-08': { nombre: 'Día de la Inmaculada Concepción de María', tipo: 'iglesia' },
  '2026-12-25': { nombre: 'Navidad', tipo: 'navidad' },
  // 2027
  '2027-01-01': { nombre: 'Año Nuevo', tipo: 'nacional' },
  '2027-02-08': { nombre: 'Carnaval', tipo: 'nacional' },
  '2027-02-09': { nombre: 'Carnaval', tipo: 'nacional' },
  '2027-03-24': { nombre: 'Día Nacional de la Memoria por la Verdad y la Justicia', tipo: 'nacional' },
  '2027-03-26': { nombre: 'Viernes Santo', tipo: 'iglesia' },
  '2027-04-02': { nombre: 'Día del Veterano y de los Caídos en la Guerra de Malvinas', tipo: 'nacional' },
  '2027-05-01': { nombre: 'Día del Trabajador', tipo: 'nacional' },
  '2027-05-25': { nombre: 'Día de la Revolución de Mayo', tipo: 'nacional' },
  '2027-06-20': { nombre: 'Día de la Bandera (Gral. Belgrano)', tipo: 'nacional' },
  '2027-06-21': { nombre: 'Paso a la Inmortalidad del Gral. Güemes', tipo: 'nacional' },
  '2027-07-09': { nombre: 'Día de la Independencia', tipo: 'nacional' },
  '2027-08-16': { nombre: 'Paso a la Inmortalidad del Gral. San Martín', tipo: 'nacional' },
  '2027-10-11': { nombre: 'Día del Respeto a la Diversidad Cultural', tipo: 'nacional' },
  '2027-11-20': { nombre: 'Día de la Soberanía Nacional', tipo: 'nacional' },
  '2027-12-08': { nombre: 'Día de la Inmaculada Concepción de María', tipo: 'iglesia' },
  '2027-12-25': { nombre: 'Navidad', tipo: 'navidad' },
};

function CalendarioFlotante() {
  const hoy = new Date();
  const [abierto, setAbierto] = useState(false);
  const [vistaAnio, setVistaAnio] = useState(hoy.getFullYear());
  const [vistaMes, setVistaMes] = useState(hoy.getMonth());
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return;
    const handleOut = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('mousedown', handleOut);
    return () => document.removeEventListener('mousedown', handleOut);
  }, [abierto]);

  const primerDiaSemana = (new Date(vistaAnio, vistaMes, 1).getDay() + 6) % 7; // 0 = Lunes
  const diasEnMes = new Date(vistaAnio, vistaMes + 1, 0).getDate();
  const celdas = [
    ...Array.from({ length: primerDiaSemana }, () => null),
    ...Array.from({ length: diasEnMes }, (_, i) => i + 1),
  ];

  const getKey = (dia) => `${vistaAnio}-${String(vistaMes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  const feriadosDelMes = [];
  for (let d = 1; d <= diasEnMes; d++) {
    const f = FERIADOS_ESPECIALES[getKey(d)];
    if (f) feriadosDelMes.push({ dia: d, ...f });
  }

  const cambiarMes = (delta) => {
    const d = new Date(vistaAnio, vistaMes + delta, 1);
    setVistaAnio(d.getFullYear());
    setVistaMes(d.getMonth());
  };

  return (
    <div ref={ref} className="fixed bottom-6 right-6 z-40">
      {abierto && (
        <div className="absolute bottom-16 right-0 w-80 sm:w-96 rounded-3xl bg-white dark:bg-[#112240] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              className="p-2 rounded-xl text-slate-500 hover:text-[#065E94] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Mes anterior"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" /></svg>
            </button>
            <span className="text-base font-extrabold text-slate-800 dark:text-white">
              {MESES_CAL[vistaMes]} {vistaAnio}
            </span>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              className="p-2 rounded-xl text-slate-500 hover:text-[#065E94] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Mes siguiente"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {DIAS_CAL.map(d => (
              <span key={d} className="text-xs font-extrabold text-slate-400 dark:text-slate-400 py-1">
                {d}
              </span>
            ))}
            {celdas.map((dia, idx) => {
              if (!dia) return <span key={`empty-${idx}`} className="h-10" />;
              const esHoy =
                dia === hoy.getDate() &&
                vistaMes === hoy.getMonth() &&
                vistaAnio === hoy.getFullYear();
              const feriado = FERIADOS_ESPECIALES[getKey(dia)];

              let cellCls = 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10';
              if (feriado?.tipo === 'navidad') {
                cellCls = 'bg-gradient-to-br from-red-500 via-rose-600 to-emerald-600 text-white shadow-md ring-2 ring-amber-300/90 dark:ring-amber-400/70';
              } else if (feriado?.tipo === 'iglesia') {
                cellCls = 'bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200 border border-violet-300/70 dark:border-violet-400/30';
              } else if (feriado?.tipo === 'nacional') {
                cellCls = 'bg-sky-100 text-sky-800 dark:bg-sky-500/25 dark:text-sky-200 border border-sky-300/70 dark:border-sky-400/30';
              }

              if (esHoy && feriado?.tipo !== 'navidad') {
                cellCls = 'bg-[#065E94] text-white shadow-sm ring-2 ring-cyan-400/70';
              }

              return (
                <div
                  key={dia}
                  title={feriado ? feriado.nombre : undefined}
                  className={`h-10 rounded-xl flex items-center justify-center text-sm font-bold transition-all relative ${cellCls}`}
                >
                  {feriado?.tipo === 'navidad' ? (
                    <span className="flex items-center gap-0.5 text-xs font-black">
                      <span>🎄</span>
                      <span>{dia}</span>
                    </span>
                  ) : (
                    dia
                  )}
                </div>
              );
            })}
          </div>

          {feriadosDelMes.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-1.5">
              {feriadosDelMes.map(f => (
                <div key={f.dia} className="flex items-center gap-2 text-xs">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      f.tipo === 'navidad'
                        ? 'bg-gradient-to-r from-red-500 to-emerald-500'
                        : f.tipo === 'iglesia'
                          ? 'bg-violet-500'
                          : 'bg-sky-500'
                    }`}
                  />
                  <span className="font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                    {f.dia}/{vistaMes + 1}:
                  </span>
                  <span className="text-slate-500 dark:text-slate-300 truncate" title={f.nombre}>
                    {f.tipo === 'navidad' ? '🎄 ¡Feliz Navidad!' : f.nombre}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setAbierto(prev => !prev)}
        className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white dark:bg-[#112240] border border-slate-200 dark:border-white/10 shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all text-slate-700 dark:text-white cursor-pointer"
        title="Abrir calendario"
      >
        <svg className="w-6 h-6 text-[#065E94] dark:text-cyan-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span className="text-sm font-extrabold whitespace-nowrap">
          {hoy.getDate()} {MESES_CORTO_CAL[hoy.getMonth()]}
        </span>
      </button>
    </div>
  );
}


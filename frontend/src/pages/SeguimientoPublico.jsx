import React, { useEffect, useState, useRef, useMemo } from 'react';
import api from '../api';
import { Link } from 'react-router-dom';
import '../styles/tables.css';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

const ROLE_AREA_MAP = {
  1: 1,
  2: 1,
  3: 3,
  4: 3,
  5: 2,
  6: 5,
  7: 4
};

function SeguimientoPublico() {
  // Declarar 'tareas' antes de cualquier uso en hooks
  const [tareas, setTareas] = useState([]);
  
  // Reiniciar el índice del carrusel cada vez que cambia la lista de tareas
  useEffect(() => {
    // Reiniciar el índice si cambia la cantidad de tareas o los ids
    setIndiceCarrusel(0);
  }, [tareas.length, JSON.stringify(tareas.map(t => t && t.id).sort())]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
  const [notifications, setNotifications] = useState({}); // { tareaId: [areaIds] }
  const [mensaje, setMensaje] = useState('');
  const [cargandoMensaje, setCargandoMensaje] = useState(true);
  const [infoImportante, setInfoImportante] = useState('');
  const [cargandoInfoImportante, setCargandoInfoImportante] = useState(true);

  // Carrusel de tareas
  const [indiceCarrusel, setIndiceCarrusel] = useState(0);
  const tareasPorVista = 6;
  const intervaloRef = useRef(null);
  useEffect(() => {
    // Limpiar cualquier intervalo previo
    if (intervaloRef.current) {
      clearInterval(intervaloRef.current);
      intervaloRef.current = null;
    }
    if (tareas.length <= tareasPorVista) {
      // Forzar el índice a 0 y nunca actualizarlo
      if (indiceCarrusel !== 0) setIndiceCarrusel(0);
      return () => {
        if (intervaloRef.current) {
          clearInterval(intervaloRef.current);
          intervaloRef.current = null;
        }
      };
    }
    // Si el índice es inválido, reiniciar
    if (indiceCarrusel >= tareas.length || indiceCarrusel % tareasPorVista !== 0) {
      setIndiceCarrusel(0);
      return () => {
        if (intervaloRef.current) {
          clearInterval(intervaloRef.current);
          intervaloRef.current = null;
        }
      };
    }
    intervaloRef.current = setInterval(() => {
      setIndiceCarrusel(prev => {
        let next = prev + tareasPorVista;
        if (next >= tareas.length) return 0;
        return next;
      });
    }, 5000);
    return () => {
      if (intervaloRef.current) {
        clearInterval(intervaloRef.current);
        intervaloRef.current = null;
      }
    };
  }, [tareas.length, tareasPorVista, indiceCarrusel]);
  useEffect(() => {
    api.get('/api/informacion')
      .then(res => setMensaje(res.data.mensaje))
      .catch(() => setMensaje(''))
      .finally(() => setCargandoMensaje(false));
    api.get('/api/informacion-importante')
      .then(res => setInfoImportante(res.data.mensaje))
      .catch(() => setInfoImportante(''))
      .finally(() => setCargandoInfoImportante(false));
  }, []);

  // Usuario autenticado (para mostrar acciones como ver historial)
  const usuario = JSON.parse(localStorage.getItem('usuario'));

  useEffect(() => {
    const fetchTareas = async () => {
      const res = await api.get('/api/tareas/0').catch(() => ({ data: [] }));
      // Siempre reemplazar el arreglo de tareas, nunca concatenar
      setTareas(Array.isArray(res.data) ? res.data : []);
      // Cargar historial de todas las tareas para el estado global
      const allHistorial = {};
      for (const t of Array.isArray(res.data) ? res.data : []) {
        const hist = await api.get(`/api/tareas/${t.id}/historial`).then(r => r.data).catch(() => []);
        allHistorial[t.id] = hist;
      }
      setHistoriales(allHistorial);
      // Cargar notificaciones por tarea (áreas + usuarios)
      try {
        const token = localStorage.getItem('token');
        const allNotif = {};
        const promises = (Array.isArray(res.data) ? res.data : []).map(t => api.get(`/api/tareas/${t.id}/notifications`, { headers: { Authorization: `Bearer ${token}` } }).then(r => ({ id: t.id, areas: r.data.areas || [], users: r.data.users || [] })).catch(() => ({ id: t.id, areas: [], users: [] })));
        const results = await Promise.all(promises);
        results.forEach(r => { allNotif[r.id] = { areas: r.areas, users: r.users }; });
        setNotifications(allNotif);
      } catch (e) {
        // ignore
      }
    };
    fetchTareas();
    const interval = setInterval(fetchTareas, 60000); // auto-refresh cada 30s
    return () => clearInterval(interval);
  }, []);

  // Escuchar eventos para actualizar notificaciones cuando otra vista las marque como leídas
  useEffect(() => {
        const handler = async () => {
      try {
        const allNotif = {};
            const token = localStorage.getItem('token');
            const promises = (tareas || []).map(t => api.get(`/api/tareas/${t.id}/notifications`, { headers: { Authorization: `Bearer ${token}` } }).then(r => ({ id: t.id, areas: r.data.areas || [], users: r.data.users || [] })).catch(() => ({ id: t.id, areas: [], users: [] })));
            const results = await Promise.all(promises);
            results.forEach(r => { allNotif[r.id] = { areas: r.areas, users: r.users }; });
            setNotifications(allNotif);
      } catch (e) {}
    };
    window.addEventListener('notificationsUpdated', handler);
    return () => window.removeEventListener('notificationsUpdated', handler);
  }, [tareas]);

  // --- Mejoras: carga de usuarios y resolución de áreas desde historial ---
  // Nuevo: lista de usuarios para mapear email->área
  const [usuarios, setUsuarios] = useState([]);

  // Nuevo: cargar usuarios para mapear email->área (si el backend ofrece /api/usuarios)
  useEffect(() => {
    api.get('/api/usuarios')
      .then(r => {
        if (Array.isArray(r.data)) setUsuarios(r.data);
      })
      .catch(() => {
        setUsuarios([]); // endpoint puede no existir, no romper la app
      });
  }, []);

  // Helpers: normalizar y mapa de email->áreaNombre
  const normalize = (s) => {
    if (!s && s !== '') return '';
    try {
      return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    } catch {
      return String(s).toLowerCase();
    }
  };

  const emailToAreaNombre = useMemo(() => {
    const map = {};
    usuarios.forEach(u => {
      const email = (u.email || u.correo || u.usuario_email || '').toLowerCase();
      if (!email) return;
      const areaFromUser = u.area || u.area_nombre || u.area_actual || (Array.isArray(u.areas) && u.areas.length > 0 ? (() => {
        const id = u.areas[0];
        const a = AREAS.find(x => x.id === id);
        return a ? a.nombre : undefined;
      })() : undefined);
      if (areaFromUser) map[email] = areaFromUser;
    });
    return map;
  }, [usuarios]);

  // Helper: intenta resolver área real de una entrada de historial
  const resolveAreaFromHistEntry = (h) => {
    if (!h) return undefined;
    // 1) si el historial trae area explícita, usarla
    if (h.area) return h.area;
    if (h.area_nombre) return h.area_nombre;
    // 2) intentar obtener por email en la entrada histórica
    const possibleEmail = (h.usuario_email || h.email || h.correo || '');
    if (possibleEmail && typeof possibleEmail === 'string' && possibleEmail.includes('@')) {
      const areaFromMap = emailToAreaNombre[possibleEmail.toLowerCase()];
      if (areaFromMap) return areaFromMap;
    }
    // 3) si la entrada trae usuario (puede ser "Nombre (Área)" o "Nombre (email)" o nombre solo), intentar extraer
    if (h.usuario) {
      // extraer contenido entre paréntesis, por ejemplo "Maria (Contabilidad)" -> Contabilidad
      const betweenParens = String(h.usuario).match(/\(([^)]+)\)/);
      if (betweenParens && betweenParens[1]) {
        return betweenParens[1].trim();
      }
      // extraer email si está dentro del string
      const m = String(h.usuario).match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
      if (m && m[1]) {
        const areaFromMap = emailToAreaNombre[m[1].toLowerCase()];
        if (areaFromMap) return areaFromMap;
      }
      // intentar buscar usuario por nombre en usuarios cargados
      const nombreNorm = normalize(h.usuario);
      const found = usuarios.find(u => normalize(u.nombre || u.usuario_nombre || u.nombre_completo || '') === nombreNorm);
      if (found) {
        const areaFromUser = found.area || found.area_nombre || found.area_actual || (Array.isArray(found.areas) && AREAS.find(a=>a.id===found.areas[0])?.nombre);
        if (areaFromUser) return areaFromUser;
      }
    }
    // 4) fallback: si la entrada trae usuario_nombre, intentar buscar por ese nombre
    if (h.usuario_nombre) {
      const nombreNorm = normalize(h.usuario_nombre);
      const found = usuarios.find(u => normalize(u.nombre || u.usuario_nombre || u.nombre_completo || '') === nombreNorm);
      if (found) {
        const areaFromUser = found.area || found.area_nombre || found.area_actual || (Array.isArray(found.areas) && AREAS.find(a=>a.id===found.areas[0])?.nombre);
        if (areaFromUser) return areaFromUser;
      }
    }
    // último recurso: undefined
    return undefined;
  };

  // Barra de avance igual que en Home (ahora usando resolveAreaFromHistEntry y normalize)
  const renderBarraAvance = (tarea) => {
    const areasTarea = tarea.areas_responsables && tarea.areas_responsables.length > 0
      ? AREAS.filter(a => tarea.areas_responsables.includes(a.id))
      : AREAS;
    if (areasTarea.length === 0) {
      return <span style={{color:'#888'}}>Sin áreas</span>;
    }
    const hist = historiales[tarea.id] || [];
    // Para cada área: por defecto 'Pendiente' (rojo). Si existe al menos una entrada en historial para el área -> checked = true
    // Si el último estado es 'En proceso' -> naranja; si 'Finalizada' -> verde. El chulo se mantiene cuando hay historial para el área.
    const estadosPorArea = [];
    const checkedPorArea = [];
    areasTarea.forEach(area => {
      const areaNorm = normalize(area.nombre);
      const obs = hist.filter(h => {
        const resolved = resolveAreaFromHistEntry(h) || '';
        return normalize(resolved) === areaNorm;
      });
      if (obs.length === 0) {
        estadosPorArea.push('Pendiente');
        checkedPorArea.push(false);
      } else {
        // sólo marcar como visto si alguna entrada indica 'visto' en el comentario
        const anyVisto = obs.some(o => (o && o.comentario && /visto/i.test(String(o.comentario))));
        checkedPorArea.push(!!anyVisto);
        const ultimo = obs[0] || obs[obs.length - 1];
        const estadoRaw = (ultimo && (ultimo.estado || ultimo.estado_tarea || ultimo.estado_actual)) || '';
        const estadoNorm = (String(estadoRaw || '').trim());
        if (/finaliz/i.test(estadoNorm)) estadosPorArea.push('Finalizada');
        else if (/en\s*proceso|proceso|procesando|enproceso/i.test(estadoNorm)) estadosPorArea.push('En proceso');
        else estadosPorArea.push('Pendiente');
      }
    });
    const getSegmentColor = (estado) => {
      if (!estado) return '#eee';
      if (estado === 'Finalizada') return '#2ecc71';
      if (estado === 'En proceso') return '#f39c12';
      return '#e74c3c';
    };
    const porcentaje = Math.round((estadosPorArea.filter(e => e === 'Finalizada').length / areasTarea.length) * 100);
    return (
      <div style={{width: 440}}>
        <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 6}}>
          {areasTarea.map(area => (
            <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 13, fontWeight: 600}}>{area.nombre}</span>
          ))}
        </div>
        <div style={{ display: 'flex', height: 24, borderRadius: 12, overflow: 'visible', border: '1px solid #ccc' }}>
          {estadosPorArea.map((estado, idx) => {
            const areaId = areasTarea[idx].id;
            const notifObj = notifications[tarea.id] || { areas: [], users: [] };
            const hasNotif = ((notifObj.areas || []).includes(areaId) || (notifObj.users || []).includes(usuario?.id));
            return (
              <div key={areaId} style={{flex: 1, position: 'relative'}}>
                {hasNotif && (
                  <div style={{position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)', background: '#ff6f00', color: '#fff', borderRadius: 999, padding: '2px 6px', fontSize: 12, fontWeight: 700}}>!</div>
                )}
                <div
                  style={{
                    height: '100%',
                    background: getSegmentColor(estado),
                    transition: 'background 0.3s',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontWeight: 'bold',
                    fontSize: 16,
                  }}
                >
                  {checkedPorArea[idx] ? '✔' : ''}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{textAlign: 'right', fontSize: 13, marginTop: 6}}>
          <b>{porcentaje}%</b>
        </div>
      </div>
    );
  };

  // Lógica de estado global por áreas responsables
  const getEstadoGlobal = (tarea) => {
    const areasTarea = tarea.areas_responsables && tarea.areas_responsables.length > 0
      ? AREAS.filter(a => tarea.areas_responsables.includes(a.id))
      : AREAS;
    const hist = historiales[tarea.id] || [];
    if (areasTarea.length === 0) return { texto: 'Sin áreas', color: '#888' };
    const estadosPorArea = areasTarea.map(area => {
      const areaNorm = normalize(area.nombre);
      const obs = hist.filter(h => normalize(resolveAreaFromHistEntry(h) || '') === areaNorm);
      if (obs.length === 0) return 'Pendiente';
      const ultimo = obs[0] || obs[obs.length - 1];
      const estadoRaw = (ultimo && (ultimo.estado || ultimo.estado_tarea || ultimo.estado_actual)) || 'Pendiente';
      const estadoNorm = (String(estadoRaw || '').trim());
      if (/finaliz/i.test(estadoNorm)) return 'Finalizada';
      if (/en\s*proceso|proceso|procesando|enproceso/i.test(estadoNorm)) return 'En proceso';
      if (/pendiente|pend/i.test(estadoNorm)) return 'Pendiente';
      return estadoNorm || 'Pendiente';
    });
    // Si todas las áreas tienen estado null o 'Pendiente', mostrar 'Pendiente'
    if (estadosPorArea.every(e => e === null || e === 'Pendiente')) return { texto: 'Pendiente', color: '#888' };
    // Si todas las áreas tienen exactamente 'Finalizada', mostrar 'Finalizada'
    if (estadosPorArea.every(e => e === 'Finalizada')) return { texto: 'Finalizada', color: '#2ecc71' };
    // En cualquier otro caso, mostrar 'En proceso'
    return { texto: 'En proceso', color: '#f39c12' };
  };

  // Marquesina para mensajes
  const marquesinaRef = useRef();
  const [marquesinaKey, setMarquesinaKey] = useState(0);
  useEffect(() => {
    setMarquesinaKey(prev => prev + 1); // reiniciar animación cuando cambian los mensajes
  }, [mensaje, infoImportante]);

  return (
    <div style={{padding: 24}}>
      {/* Cabecera: título y acciones */}
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 16}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          <h1 style={{margin: 0}}>Seguimiento de Tareas (Vista Pública)</h1>
        </div>
        <div>
          {/* Historial no disponible en la vista pública */}
        </div>
      </div>
      {/* El resto de la página (tareas, etc) */}
      <div style={{marginTop: 30}}>
        <table className="shared-table">
          <thead>
            <tr>
                <th className="shared-th" style={{width: '12%'}}>Creación</th>
                <th className="shared-th" style={{width: '12%'}}>Fecha de entrega</th>
                <th className="shared-th" style={{width: '20%'}}>Empresa</th>
                <th className="shared-th" style={{width: '20%'}}>Máquina / Equipo</th>
                <th className="shared-th" style={{width: '36%'}}>Progreso por área</th>
              </tr>
          </thead>
          <tbody>
              {tareas.length === 0 && (
                <tr><td colSpan={5}>No hay tareas registradas.</td></tr>
              )}
            {(() => {
              let tareasAMostrar = [];
              if (tareas.length <= tareasPorVista) {
                tareasAMostrar = tareas;
              } else {
                // Si hay más de 8, mostrar solo 8 por vez (carrusel)
                let safeIndex = Math.max(0, Math.min(indiceCarrusel, tareas.length - tareasPorVista));
                tareasAMostrar = tareas.slice(safeIndex, safeIndex + tareasPorVista);
              }
              return tareasAMostrar.map(t => {
                const estadoGlobal = getEstadoGlobal(t);
                return (
                  <tr key={t.id} className="table-row">
                      <td className="shared-td" style={{width: '12%'}}>{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                      <td className="shared-td" style={{width: '12%'}}>
                        {t.fecha_entrega
                          ? new Date(t.fecha_entrega).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' })
                          : <span style={{color:'#888'}}>Sin fecha</span>
                        }
                      </td>
                      <td className="shared-td" style={{width: '20%'}}>
                        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                          <Link to={`/tarea/${t.id}`}>{t.titulo}</Link>
                          {(() => {
                            try {
                              const usuario = JSON.parse(localStorage.getItem('usuario')) || {};
                              const areaOfUser = ROLE_AREA_MAP[usuario.rol_id] || usuario.rol_id;
                              const notifObj = notifications[t.id] || { areas: [], users: [] };
                              const has = ((notifObj.areas || []).includes(areaOfUser) || (notifObj.users || []).includes(usuario?.id));
                              if (has) return <span style={{background: '#ff6f00', color: '#fff', borderRadius: 6, padding: '2px 6px', fontSize: 12, fontWeight: 700}}>!</span>;
                            } catch (e) {}
                            return null;
                          })()}
                        </div>
                      </td>
                      <td className="shared-td" style={{width: '20%'}}>
                        {t.maquina || t.equipo || t.maquina_equipo || t.equipo_maquina || t.device || t.maquinaEquipo || <span style={{color:'#888'}}>No aplica</span>}
                      </td>
                      <td className="shared-td" style={{width: '36%'}}>
                      <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
                        <div style={{alignSelf: 'flex-start'}}>
                          <span
                            style={{
                              background: estadoGlobal.color || '#888',
                              color: '#fff',
                              padding: '4px 8px',
                              borderRadius: 12,
                              fontSize: 12,
                              fontWeight: 600,
                              display: 'inline-block'
                            }}
                          >
                            {estadoGlobal.texto}
                          </span>
                        </div>
                        <div title={estadoGlobal.texto} aria-label={`Estado global: ${estadoGlobal.texto}`}>
                          {renderBarraAvance(t)}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              });
            })()}
          </tbody>
        </table>
      </div>
      {/* Marquesina fija abajo */}
      <div style={{position: 'fixed', left: 0, bottom: 0, width: '100vw', background: '#e3f2fd', borderTop: '2px solid #1976d2', boxShadow: '0 -2px 8px rgba(25, 118, 210, 0.10)', padding: '12px 0', zIndex: 150, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8}}>
        <div style={{width: '100%', height: 48, overflow: 'hidden', display: 'flex', alignItems: 'center'}}>
          <div
            key={marquesinaKey + '-msj'}
            style={{
              display: 'inline-block',
              whiteSpace: 'nowrap',
              animation: 'marquesina-msj 15s linear infinite',
              fontSize: 22,
              color: '#1976d2',
              minWidth: '100%',
              fontWeight: 500,
              lineHeight: '48px',
            }}
          >
            {cargandoMensaje ? 'Cargando mensaje...' : (mensaje || 'No hay mensaje para esta semana.')}
          </div>
        </div>
        <div style={{width: '100%', height: 48, overflow: 'hidden', display: 'flex', alignItems: 'center'}}>
          <div
            key={marquesinaKey + '-info'}
            style={{
              display: 'inline-block',
              whiteSpace: 'nowrap',
              animation: 'marquesina-info 25s linear infinite',
              fontSize: 28,
              color: '#d32f2f',
              minWidth: '100%',
              fontWeight: 700,
              lineHeight: '48px',
            }}
          >
            {cargandoInfoImportante ? 'Cargando información...' : (infoImportante || 'No hay información importante.')}
          </div>
        </div>
        <style>{`
          @keyframes marquesina-msj {
            0% { transform: translateX(100%); }
            100% { transform: translateX(-100%); }
          }
          @keyframes marquesina-info {
            0% { transform: translateX(100%); }
            100% { transform: translateX(-100%); }
          }
        `}</style>
      </div>
    </div>
  );
}

export default SeguimientoPublico; 
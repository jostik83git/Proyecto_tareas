console.log('Home.jsx se está renderizando');console.log('Home.jsx se está renderizando');

import React, { useEffect, useState } from 'react';
import api from '../api';
import '../styles/tables.css';
import LogoutButton from '../components/LogoutButton';
import { Link } from 'react-router-dom';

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

// Helpers for fuzzy matching company names
const normalizeString = (s) => {
  if (!s && s !== '') return '';
  try {
    return String(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\w\s-]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  } catch (e) {
    return String(s || '').toLowerCase().trim();
  }
};

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

const similarEnough = (a, b, threshold = 0.8) => {
  const na = normalizeString(a || '');
  const nb = normalizeString(b || '');
  if (!na && !nb) return true;
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return false;
  const sim = 1 - dist / maxLen;
  return sim >= threshold;
};

function Home() {
  const [tareas, setTareas] = useState([]);
  const [displayTasks, setDisplayTasks] = useState([]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
  const [notifications, setNotifications] = useState({}); // { tareaId: [areaIds] }
  const [unreadCount, setUnreadCount] = useState(0);
  const [usuario, setUsuario] = useState(() => JSON.parse(localStorage.getItem('usuario')));

  useEffect(() => {
    const handleStorage = () => {
      setUsuario(JSON.parse(localStorage.getItem('usuario')));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // IDs de roles autorizados para crear tareas
  const rolesCreador = [1, 2, 3, 4, 6]; // Director Operativo, Coordinador Operativo, Director Comercial, Coordinador Comercial, Gerencia
  const rolId = usuario && usuario.rol_id ? Number(usuario.rol_id) : null;
  // Permitimos también de forma explícita al usuario info@airecomed.com
  const puedeCrear = usuario && (rolesCreador.includes(rolId) || (usuario.email && String(usuario.email).toLowerCase() === 'info@airecomed.com'));

  // Depuración: mostrar usuario y rolId en consola
  console.log('Usuario:', usuario);
  console.log('rolId:', rolId);

  // Todos los usuarios autenticados pueden ver el historial
  const puedeVerHistorial = !!usuario;

  // Mensaje semanal (localStorage por simplicidad)
  const rolesMensaje = [1, 3, 6];
  const puedeEditarMensaje = usuario && rolesMensaje.includes(rolId);
  const [mensaje, setMensaje] = useState('');
  const [editandoMensaje, setEditandoMensaje] = useState(false);
  const [cargandoMensaje, setCargandoMensaje] = useState(true);
  const [errorMensaje, setErrorMensaje] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');

  useEffect(() => {
    api.get('/api/informacion')
      .then(res => setMensaje(res.data.mensaje))
      .catch(() => setMensaje(''))
      .finally(() => setCargandoMensaje(false));
  }, []);

  const guardarMensaje = async () => {
    setErrorMensaje('');
    try {
      await api.put('/api/informacion', { mensaje }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setEditandoMensaje(false);
    } catch (err) {
      setErrorMensaje(err.response?.data?.error || 'Error al guardar el mensaje');
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    // Obtener todas las tareas (uso público)
    api.get('/api/tareas/0')
      .then(res => {
        setTareas(res.data || []);
      })
      .catch(() => setTareas([]));
  }, []);

  // Cuando cambian las tareas, el filtro de empresa o el usuario, cargar historial y notificaciones sólo para las tareas visibles
  useEffect(() => {
    const loadForVisible = async () => {
      const token = localStorage.getItem('token');
      // tareas filtradas por companyFilter
      const visible = tareas.filter(t => {
        if (!companyFilter) return true;
        const name = (t.empresa || t.titulo || '').toString();
        return similarEnough(name, companyFilter, 0.8);
      });
      // Cargar historiales sólo para visibles
      const newHist = { ...historiales };
      try {
        const histPromises = visible.map(t => api.get(`/api/tareas/${t.id}/historial`).then(r => ({ id: t.id, data: r.data })).catch(() => ({ id: t.id, data: [] })));
        const histResults = await Promise.all(histPromises);
        histResults.forEach(r => { newHist[r.id] = r.data; });
        setHistoriales(newHist);
      } catch (e) {
        // ignore
      }

      // Cargar notificaciones (áreas + directas a usuarios) sólo para visibles
      const newNotifs = {};
      try {
        const notifPromises = visible.map(t => api.get(`/api/tareas/${t.id}/notifications`, { headers: { Authorization: `Bearer ${token}` } }).then(r => ({ id: t.id, areas: r.data.areas || [], users: r.data.users || [] })).catch(() => ({ id: t.id, areas: [], users: [] })));
        const notifResults = await Promise.all(notifPromises);
        notifResults.forEach(r => { newNotifs[r.id] = { areas: r.areas, users: r.users }; });
        setNotifications(newNotifs);
      } catch (e) {
        // ignore
      }

      // Ordenar visible para mostrar primero tareas con notificaciones para el área del usuario
      const areaOfUser = usuario ? ROLE_AREA_MAP[usuario.rol_id] || usuario.rol_id : null;
      const ordered = visible.slice().sort((a, b) => {
        const aObj = newNotifs[a.id] || { areas: [], users: [] };
        const bObj = newNotifs[b.id] || { areas: [], users: [] };
        const aHas = ((aObj.areas || []).includes(areaOfUser) || (aObj.users || []).includes(usuario?.id)) ? 1 : 0;
        const bHas = ((bObj.areas || []).includes(areaOfUser) || (bObj.users || []).includes(usuario?.id)) ? 1 : 0;
        return bHas - aHas; // tareas con notifs primero
      });
      setDisplayTasks(ordered);

      // Actualizar contador general de notificaciones
      try {
        const nc = await api.get('/api/notifications', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data).catch(() => ({ count: 0 }));
        setUnreadCount(nc.count || 0);
      } catch (e) {}
    };
    loadForVisible();
    // re-run when tareas, filter or usuario changes
  }, [tareas, companyFilter, usuario]);

  // Derived list of companies for filter (use normalized keys to dedupe)
  const companiesMap = {};
  tareas.forEach(t => {
    const raw = (t.empresa || t.titulo || '').toString().trim();
    const key = normalizeString(raw);
    if (raw && !companiesMap[key]) companiesMap[key] = raw;
  });
  const companies = Object.values(companiesMap);

  // Escuchar eventos para actualizar notificaciones cuando otra vista las marque como leídas
  useEffect(() => {
    const handler = async (ev) => {
      try {
        // refrescar contador global
        const token = localStorage.getItem('token');
        const nc = await api.get('/api/notifications', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data).catch(() => ({ count: 0 }));
        setUnreadCount(nc.count || 0);
        // refrescar notificaciones por tarea (áreas + usuarios)
        const allNotif = {};
        const promises = (tareas || []).map(t => api.get(`/api/tareas/${t.id}/notifications`, { headers: { Authorization: `Bearer ${token}` } }).then(r => ({ id: t.id, areas: r.data.areas || [], users: r.data.users || [] })).catch(() => ({ id: t.id, areas: [], users: [] })));
        const results = await Promise.all(promises);
        results.forEach(r => { allNotif[r.id] = { areas: r.areas, users: r.users }; });
        setNotifications(allNotif);
      } catch (e) {}
    };
    window.addEventListener('notificationsUpdated', handler);
    return () => window.removeEventListener('notificationsUpdated', handler);
  }, [tareas]);

  // Lógica de estado global por áreas responsables
  const getEstadoGlobal = (tarea) => {
    const areasTarea = tarea.areas_responsables && tarea.areas_responsables.length > 0
      ? AREAS.filter(a => tarea.areas_responsables.includes(a.id))
      : AREAS;
    const hist = historiales[tarea.id] || [];
    if (areasTarea.length === 0) return { texto: 'Sin áreas', color: '#888' };
    const estadosPorArea = areasTarea.map(area => {
      const obs = hist.filter(h => h.area === area.nombre);
      if (obs.length === 0) return null;
      const ultimo = obs[0] || obs[obs.length - 1];
      return (ultimo && ultimo.estado) ? ultimo.estado : null;
    });
    // Si todas las áreas tienen estado null o 'Pendiente', mostrar 'Pendiente'
    if (estadosPorArea.every(e => e === null || e === 'Pendiente')) return { texto: 'Pendiente', color: '#888' };
    // Si todas las áreas tienen exactamente 'Finalizada', mostrar 'Finalizada'
    if (estadosPorArea.every(e => e === 'Finalizada')) return { texto: 'Finalizada', color: '#2ecc71' };
    // En cualquier otro caso, mostrar 'En proceso'
    return { texto: 'En proceso', color: '#f39c12' };
  };

  // Usamos estilos compartidos desde frontend/src/styles/tables.css

  // Barra de avance igual que antes
  const renderBarraAvance = (tarea) => {
    // Mostrar todas las áreas, pero solo colorear las responsables
    let areasResponsables = [];
    if (Array.isArray(tarea.areas_responsables)) {
      areasResponsables = tarea.areas_responsables;
    } else if (typeof tarea.areas_responsables === 'string') {
      try {
        const parsed = JSON.parse(tarea.areas_responsables);
        areasResponsables = Array.isArray(parsed) ? parsed : [];
      } catch {
        areasResponsables = [];
      }
    }
    const hist = historiales[tarea.id] || [];
    // Para cada área responsable: estado por defecto 'Pendiente' (rojo). Si existe cualquier entrada en el historial para el área,
    // marcamos `checked = true` (mostrar chulo). Si el último estado es 'En proceso' o 'Finalizada' se cambia el color.
    const estadoPorArea = {};
    const checkedPorArea = {};
    areasResponsables.forEach(areaId => {
      const areaObj = AREAS.find(a => a.id === areaId);
      if (!areaObj) return;
      // Buscar todas las entradas del historial que parezcan pertenecer a esta área
      const obs = hist.filter(h => {
        if (!h) return false;
        if (h.area && h.area === areaObj.nombre) return true;
        if (h.area_nombre && h.area_nombre === areaObj.nombre) return true;
        // como fallback, si el campo usuario contiene el nombre del área
        if (h.usuario && typeof h.usuario === 'string' && h.usuario.includes(areaObj.nombre)) return true;
        return false;
      });
      if (obs.length === 0) {
        estadoPorArea[areaId] = 'Pendiente';
        checkedPorArea[areaId] = false;
      } else {
        // si hubo al menos una entrada, sólo consideramos como "visto" (checked)
        // cuando alguna entrada tiene comentario que indique 'visto' (evitar que los registros iniciales marquen chulo)
        const anyVisto = obs.some(o => (o && o.comentario && /visto/i.test(String(o.comentario))));
        checkedPorArea[areaId] = !!anyVisto;
        const ultimo = obs[0] || obs[obs.length - 1];
        const estadoRaw = (ultimo && (ultimo.estado || ultimo.estado_tarea || ultimo.estado_actual)) || '';
        const estadoNorm = String(estadoRaw || '').trim();
        if (/finaliz/i.test(estadoNorm)) estadoPorArea[areaId] = 'Finalizada';
        else if (/en\s*proceso|proceso|procesando|enproceso/i.test(estadoNorm)) estadoPorArea[areaId] = 'En proceso';
        else estadoPorArea[areaId] = 'Pendiente';
      }
    });
    // porcentaje: contar como completadas las áreas cuya última lectura sea 'Finalizada'
    const total = areasResponsables.length > 0 ? areasResponsables.length : 1;
    const completadas = areasResponsables.filter(areaId => estadoPorArea[areaId] === 'Finalizada').length;
    const porcentaje = Math.round((completadas / total) * 100);
    const getSegmentColor = (areaId) => {
      const estado = estadoPorArea[areaId];
      if (estado === 'Finalizada') return '#2ecc71';
      if (estado === 'En proceso') return '#f39c12';
      return '#e74c3c'; // Pendiente
    };
    return (
      <div style={{width: 440}}>
        <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 6}}>
          {AREAS.filter(area => areasResponsables.includes(area.id)).map(area => (
            <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 13, fontWeight: 600}}>{area.nombre}</span>
          ))}
        </div>
        <div style={{ display: 'flex', height: 24, borderRadius: 12, overflow: 'visible', border: '1px solid #ccc' }}>
          {AREAS.filter(area => areasResponsables.includes(area.id)).map(area => {
            const notifObj = notifications[tarea.id] || { areas: [], users: [] };
            const hasNotif = ((notifObj.areas || []).includes(area.id) || (notifObj.users || []).includes(usuario?.id));
            return (
              <div key={area.id} style={{flex: 1, position: 'relative'}}>
                {hasNotif && (
                      <div style={{position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)', background: '#ff6f00', color: '#fff', borderRadius: 999, padding: '2px 6px', fontSize: 12, fontWeight: 700}}>!</div>
                    )}
                <div
                  style={{
                    height: '100%',
                    background: getSegmentColor(area.id),
                    transition: 'background 0.3s',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontWeight: 'bold',
                    fontSize: 16,
                  }}
                >
                  {checkedPorArea[area.id] ? '✔' : ''}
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
  // Depuración directa en el render
  console.log(
    'Render botón Nueva Tarea:',
    usuario,
    usuario && [1,2,3,4,6].includes(Number(usuario.rol_id)),
    'rolId:', usuario && usuario.rol_id,
    'typeof rolId:', usuario && typeof usuario.rol_id
  );
  // No renderizar nada hasta que el usuario esté cargado
  if (!usuario) return null;
  console.log('Usuario antes del render:', usuario);
  return (
    <div>
      <div style={{display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: 24, marginBottom: 16}}>
        <h1 style={{margin: 0}}>Seguimiento de Tareas</h1>
      </div>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          {/* Mostrar botón de registro solo para usuarios autenticados con rol 1, 3 o 6 */}
          {usuario && [1, 3, 6].includes(Number(usuario.rol_id)) && (
            <Link to="/registro"><button>Registro</button></Link>
          )}
          {puedeEditarMensaje && (
            <>
              <Link to="/editar-mensaje"><button>Editar mensaje semanal</button></Link>
              <Link to="/editar-informacion-importante" style={{marginLeft: 8}}><button>Editar información importante</button></Link>
              <Link to="/usuarios" style={{marginLeft: 8}}><button>Gestión de usuarios</button></Link>
            </>
          )}
          {puedeVerHistorial && (
            <Link to="/historial">
              <button>Ver historial de tareas</button>
            </Link>
          )}
{usuario && (
            <span style={{display: 'inline-flex', alignItems: 'center', gap: 8, color:'#374151', fontWeight:'500', fontSize:16, padding:'0 10px'}}>
              <span>{usuario.nombre} ({usuario.email})</span>
            </span>
)}
          <LogoutButton />
        </div>
      </div>
      {puedeCrear && (
        <div style={{margin: '10px 0'}}>
          <Link to="/nueva">
            <button>Nueva Tarea</button>
          </Link>
        </div>
      )}
      <table className="shared-table">
        <div style={{display: 'flex', gap: 8, alignItems: 'center', margin: '12px 0'}}>
          <label style={{fontWeight:600}}>Filtrar por empresa:</label>
          <select value={companyFilter} onChange={e => setCompanyFilter(e.target.value)}>
            <option value="">Todas</option>
            {companies.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {companyFilter && <button onClick={() => setCompanyFilter('')}>Limpiar</button>}
        </div>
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
          {displayTasks.length === 0 && (
            <tr><td colSpan={5}>No hay tareas registradas.</td></tr>
          )}
          {displayTasks.map(t => {
            const estadoGlobal = getEstadoGlobal(t);
            return (
              <tr key={t.id} style={{borderBottom: '1px solid #eee'}}>
                <td className="shared-td" style={{width: '12%'}}>{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                <td className="shared-td" style={{width: '12%'}}>
                  {t.fecha_entrega
                    ? new Date(t.fecha_entrega).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' })
                    : <span style={{color:'#888'}}>Sin fecha</span>
                  }
                </td>
                <td className="shared-td" style={{width: '20%'}}>
                  <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                    <Link to={`/tarea/${t.id}`} style={{fontSize: 15}}>{t.titulo}</Link>
                    {(() => {
                      try {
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
                          fontWeight: 600,
                          display: 'inline-block'
                        }}
                          className="table-badge"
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
          })}
        </tbody>
      </table>
      {/* Mensaje semanal */}
      <div style={{marginTop: 40, padding: 16, background: '#f8f8f8', borderRadius: 8, border: '1px solid #ddd'}}>
        <b>Mensaje semanal:</b><br />
        {cargandoMensaje ? (
          <span style={{color:'#888'}}>Cargando mensaje...</span>
        ) : editandoMensaje ? (
          <div>
            <textarea value={mensaje} onChange={e => setMensaje(e.target.value)} style={{width: '100%', minHeight: 60}} />
            <button onClick={guardarMensaje}>Guardar</button>
            <button onClick={() => setEditandoMensaje(false)} style={{marginLeft: 8}}>Cancelar</button>
            {errorMensaje && <div style={{color:'red'}}>{errorMensaje}</div>}
          </div>
        ) : (
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <span>{mensaje || <span style={{color:'#888'}}>No hay mensaje para esta semana.</span>}</span>
            {puedeEditarMensaje && (
              <button onClick={() => setEditandoMensaje(true)} style={{marginLeft: 16}}>Editar mensaje</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default Home; 
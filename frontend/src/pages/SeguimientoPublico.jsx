import React, { useEffect, useState, useRef, useMemo } from 'react';
import api from '../api';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

function SeguimientoPublico() {
  // Declarar 'tareas' antes de cualquier uso en hooks
  const [tareas, setTareas] = useState([]);
  
  // Reiniciar el índice del carrusel cada vez que cambia la lista de tareas
  useEffect(() => {
    // Reiniciar el índice si cambia la cantidad de tareas o los ids
    setIndiceCarrusel(0);
  }, [tareas.length, JSON.stringify(tareas.map(t => t && t.id).sort())]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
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
    };
    fetchTareas();
    const interval = setInterval(fetchTareas, 30000); // auto-refresh cada 30s
    return () => clearInterval(interval);
  }, []);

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
    // Para cada área, buscar el último estado registrado (comparación normalizada)
    const estadosPorArea = areasTarea.map(area => {
      const areaNorm = normalize(area.nombre);
      // filtrar historial comparando área resuelta de cada entrada
      const obs = hist.filter(h => {
        const resolved = resolveAreaFromHistEntry(h) || '';
        return normalize(resolved) === areaNorm;
      });
      if (obs.length === 0) return 'Pendiente';
      return obs[obs.length - 1].estado || 'Pendiente';
    });
    // Un área está en verde solo si su último estado es 'Finalizada', en naranja si es 'En proceso', en rojo si es 'Pendiente'
    const getSegmentColor = (estado) => {
      if (estado === 'Finalizada') return '#2ecc71';
      if (estado === 'En proceso') return '#f39c12';
      if (estado === 'Pendiente' || estado === null) return '#e74c3c';
      return '#eee';
    };
    const porcentaje = Math.round((estadosPorArea.filter(e => e === 'Finalizada').length / areasTarea.length) * 100);
    return (
      <div style={{width: 320}}>
        <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 2}}>
          {areasTarea.map(area => (
            <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 11}}>{area.nombre}</span>
          ))}
        </div>
        <div style={{ display: 'flex', height: 18, borderRadius: 9, overflow: 'hidden', border: '1px solid #ccc' }}>
          {estadosPorArea.map((estado, idx) => (
            <div
              key={areasTarea[idx].id}
              style={{
                flex: 1,
                background: getSegmentColor(estado),
                transition: 'background 0.3s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontWeight: 'bold',
                fontSize: 12,
              }}
            >
              {estado === 'Finalizada' ? '✔' : ''}
            </div>
          ))}
        </div>
        <div style={{textAlign: 'right', fontSize: 12, marginTop: 2}}>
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
      const obs = hist.filter(h => h.area === area.nombre);
      if (obs.length === 0) return 'Pendiente';
      return obs[obs.length - 1].estado || 'Pendiente';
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
      {/* Solo el título, sin fecha/hora extra */}
      <div style={{display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: 16, marginBottom: 16}}>
        <h1 style={{margin: 0}}>Seguimiento de Tareas (Vista Pública)</h1>
      </div>
      {/* El resto de la página (tareas, etc) */}
      <div style={{marginTop: 30}}>
        <table style={{width: '100%', borderCollapse: 'collapse'}}>
          <thead>
            <tr>
              <th style={{textAlign: 'left', padding: 8}}>Creación</th>
              <th style={{textAlign: 'left', padding: 8}}>Usuario responsable</th>
              <th style={{textAlign: 'left', padding: 8}}>Empresa</th>
              <th style={{textAlign: 'left', padding: 8}}>Detalle</th>
              <th style={{textAlign: 'left', padding: 8}}>Estado</th>
              <th style={{textAlign: 'left', padding: 8}}>Progreso por área</th>
              <th style={{textAlign: 'left', padding: 8}}>Fecha de entrega</th>
              <th style={{textAlign: 'left', padding: 8}}>Última actualización</th>
            </tr>
          </thead>
          <tbody>
            {tareas.length === 0 && (
              <tr><td colSpan={8}>No hay tareas registradas.</td></tr>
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
                  <tr key={t.id} style={{borderBottom: '1px solid #eee'}}>
                    <td style={{padding: 8}}>{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                    <td style={{padding: 8}}>{t.usuario_nombre || t.usuario_responsable || t.creador || <span style={{color:'#888'}}>Sin usuario</span>}</td>
                    <td style={{padding: 8}}>{t.titulo}</td>
                    <td style={{padding: 8, maxWidth: 220, whiteSpace: 'pre-line', overflowWrap: 'break-word'}}>{t.detalle || t.descripcion || <span style={{color:'#888'}}>Sin detalle</span>}</td>
                    <td style={{padding: 8}}>
                      <span style={{background: estadoGlobal.color, color: '#fff', padding: '2px 10px', borderRadius: 8}}>
                        {estadoGlobal.texto}
                      </span>
                    </td>
                    <td style={{padding: 8}}>{renderBarraAvance(t)}</td>
                    <td style={{padding: 8}}>{t.fecha_entrega || <span style={{color:'#888'}}>Sin fecha</span>}</td>
                    <td style={{padding: 8}}>
                      {t.fecha_actualizacion ? new Date(t.fecha_actualizacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}<br />
                      <span style={{fontSize: 11, color: '#888'}}>{t.area || ''}</span>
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
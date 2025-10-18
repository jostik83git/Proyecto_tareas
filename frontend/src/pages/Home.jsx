console.log('Home.jsx se está renderizando');console.log('Home.jsx se está renderizando');

import React, { useEffect, useState } from 'react';
import api from '../api';
import LogoutButton from '../components/LogoutButton';
import { Link } from 'react-router-dom';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

function Home() {
  const [tareas, setTareas] = useState([]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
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
  const puedeCrear = usuario && rolesCreador.includes(rolId);

  // Depuración: mostrar usuario y rolId en consola
  console.log('Usuario:', usuario);
  console.log('rolId:', rolId);

  // IDs de roles autorizados para ver historial
  const rolesHistorial = [1, 3, 6];
  const puedeVerHistorial = usuario && rolesHistorial.includes(rolId);

  // Mensaje semanal (localStorage por simplicidad)
  const rolesMensaje = [1, 3, 6];
  const puedeEditarMensaje = usuario && rolesMensaje.includes(rolId);
  const [mensaje, setMensaje] = useState('');
  const [editandoMensaje, setEditandoMensaje] = useState(false);
  const [cargandoMensaje, setCargandoMensaje] = useState(true);
  const [errorMensaje, setErrorMensaje] = useState('');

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
    api.get(`/api/tareas/${usuario.id}`)
      .then(async res => {
        setTareas(res.data);
        // Cargar historial de todas las tareas para el estado global
        const allHistorial = {};
        for (const t of res.data) {
          const hist = await api.get(`/api/tareas/${t.id}/historial`).then(r => r.data).catch(() => []);
          allHistorial[t.id] = hist;
        }
        setHistoriales(allHistorial);
      })
      .catch(() => setTareas([]));
  }, []);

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
      return obs[obs.length - 1].estado || null;
    });
    // Si todas las áreas tienen estado null o 'Pendiente', mostrar 'Pendiente'
    if (estadosPorArea.every(e => e === null || e === 'Pendiente')) return { texto: 'Pendiente', color: '#888' };
    // Si todas las áreas tienen exactamente 'Finalizada', mostrar 'Finalizada'
    if (estadosPorArea.every(e => e === 'Finalizada')) return { texto: 'Finalizada', color: '#2ecc71' };
    // En cualquier otro caso, mostrar 'En proceso'
    return { texto: 'En proceso', color: '#f39c12' };
  };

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
    // Para cada área responsable, buscar el último estado registrado en el historial
    const estadoPorArea = {};
    areasResponsables.forEach(areaId => {
      const areaObj = AREAS.find(a => a.id === areaId);
      if (!areaObj) return;
      // Buscar el último registro de esa área en el historial
      const obs = hist.filter(h => h.area === areaObj.nombre);
      if (obs.length === 0) {
        estadoPorArea[areaId] = 'Pendiente';
      } else {
        estadoPorArea[areaId] = obs[obs.length - 1].estado || 'Pendiente';
      }
    });
    // Calcular porcentaje de avance real
    const total = areasResponsables.length > 0 ? areasResponsables.length : 1;
    const completadas = areasResponsables.filter(areaId => estadoPorArea[areaId] && estadoPorArea[areaId] !== 'Pendiente').length;
    const porcentaje = Math.round((completadas / total) * 100);
    const getSegmentColor = (areaId) => {
      if (!areasResponsables.includes(areaId)) return '#f3f3f3';
      const estado = estadoPorArea[areaId];
      if (estado === 'Finalizada') return '#2ecc71'; // verde
      if (estado === 'En proceso') return '#f39c12'; // amarillo
      return '#e74c3c'; // rojo (pendiente o cualquier otro)
    };
    return (
      <div style={{width: 320}}>
        <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 2}}>
          {AREAS.filter(area => areasResponsables.includes(area.id)).map(area => (
            <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 11}}>{area.nombre}</span>
          ))}
        </div>
        <div style={{ display: 'flex', height: 18, borderRadius: 9, overflow: 'hidden', border: '1px solid #ccc' }}>
          {AREAS.filter(area => areasResponsables.includes(area.id)).map(area => (
            <div
              key={area.id}
              style={{
                flex: 1,
                background: getSegmentColor(area.id),
                transition: 'background 0.3s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontWeight: 'bold',
                fontSize: 12
              }}
            >
              {estadoPorArea[area.id] && estadoPorArea[area.id] !== 'Pendiente' ? '✔' : ''}
            </div>
          ))}
        </div>
        <div style={{textAlign: 'right', fontSize: 12, marginTop: 2}}>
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
            <span style={{color:'#374151', fontWeight:'500', fontSize:16, padding:'0 10px'}}>
              {usuario.nombre} ({usuario.email})
            </span>
)}
          <LogoutButton />
        </div>
      </div>
      {usuario && [1,2,3,4,6].includes(Number(usuario.rol_id)) && (
        <div style={{margin: '10px 0'}}>
          <Link to="/nueva">
            <button>Nueva Tarea</button>
          </Link>
        </div>
      )}
      <table style={{width: '100%', borderCollapse: 'collapse', marginTop: 20}}>
        <thead>
          <tr>
            <th style={{textAlign: 'left', padding: 8}}>Creación</th>
            <th style={{textAlign: 'left', padding: 8}}>Empresa</th>
            <th style={{textAlign: 'left', padding: 8}}>Estado</th>
            <th style={{textAlign: 'left', padding: 8}}>Progreso por área</th>
            <th style={{textAlign: 'left', padding: 8}}>Usuario responsable</th>
            <th style={{textAlign: 'left', padding: 8}}>Fecha de entrega</th>
            <th style={{textAlign: 'left', padding: 8}}>Última actualización</th>
          </tr>
        </thead>
        <tbody>
          {tareas.length === 0 && (
            <tr><td colSpan={7}>No hay tareas registradas.</td></tr>
          )}
          {tareas.map(t => {
            const estadoGlobal = getEstadoGlobal(t);
            return (
              <tr key={t.id} style={{borderBottom: '1px solid #eee'}}>
                <td style={{padding: 8}}>{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                <td style={{padding: 8}}>
                  <Link to={`/tarea/${t.id}`}>{t.titulo}</Link>
                </td>
                <td style={{padding: 8}}>
                  <span style={{background: estadoGlobal.color, color: '#fff', padding: '2px 10px', borderRadius: 8}}>
                    {estadoGlobal.texto}
                  </span>
                </td>
                <td style={{padding: 8}}>{renderBarraAvance(t)}</td>
                <td style={{padding: 8}}>{t.usuario_nombre || <span style={{color:'#888'}}>Sin usuario</span>}</td>
                <td style={{padding: 8}}>{t.fecha_entrega || <span style={{color:'#888'}}>Sin fecha</span>}</td>
                <td style={{padding: 8}}>
                  {t.fecha_actualizacion ? new Date(t.fecha_actualizacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}<br />
                  <span style={{fontSize: 11, color: '#888'}}>{t.area || ''}</span>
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
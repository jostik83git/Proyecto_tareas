import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

function TareaDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tarea, setTarea] = useState(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({ titulo: '', descripcion: '', estado: '', area_actual_id: '', observacion: '', fecha_entrega: '' });
  const [historial, setHistorial] = useState([]);
  const [success, setSuccess] = useState(false);
  const usuario = JSON.parse(localStorage.getItem('usuario'));

  // Roles autorizados para eliminar
  const rolesEliminar = [1, 3, 4, 6];
  // Todos los roles pueden editar según tu tabla
  const puedeEliminar = usuario && rolesEliminar.includes(usuario.rol_id);
  const puedeEditar = !!usuario;

  // Roles que pueden retroceder estado
  const rolesRetroceso = [1, 3, 6];
  const puedeRetroceder = usuario && rolesRetroceso.includes(usuario.rol_id);

  useEffect(() => {
    api.get(`/api/tareas/0`)
      .then(res => {
        const t = res.data.find(t => t.id === Number(id));
        setTarea(t);
        if (t) setForm({ titulo: t.titulo, descripcion: t.descripcion || '', estado: t.estado, area_actual_id: t.area_actual_id || '', observacion: '', fecha_entrega: t.fecha_entrega || '' });
      })
      .catch(() => setError('Error al cargar la tarea'));
    api.get(`/api/tareas/${id}/historial`).then(res => setHistorial(res.data)).catch(() => setHistorial([]));
  }, [id]);

  const handleDelete = async () => {
    if (!window.confirm('¿Seguro que deseas eliminar esta tarea?')) return;
    try {
      await api.delete(`/api/tareas/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Error al eliminar la tarea');
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    try {
      await api.put(`/api/tareas/${id}`,
        {
          titulo: form.titulo,
          descripcion: form.descripcion,
          estado: form.estado,
          fecha_entrega: form.fecha_entrega,
          area_id: tarea.area_actual_id,
          comentario: form.observacion
        },
        {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }
      );
      setEditando(false);
      setSuccess(true);
      // Recargar tarea e historial
      const res = await api.get(`/api/tareas/0`);
      const t = res.data.find(t => t.id === Number(id));
      setTarea(t);
      setForm(f => ({ ...f, observacion: '' }));
      const hist = await api.get(`/api/tareas/${id}/historial`);
      setHistorial(hist.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al actualizar la tarea');
    }
  };

  if (!tarea) return <div>Cargando...</div>;

  // Solo puede actualizar el estado/área el usuario del área actual
  const areasTarea = tarea.areas_responsables && tarea.areas_responsables.length > 0
    ? AREAS.filter(a => tarea.areas_responsables.includes(a.id))
    : AREAS;
  const areaActual = areasTarea.find(a => a.id === tarea.area_actual_id);
  const idxAreaActual = areasTarea.findIndex(a => a.id === tarea.area_actual_id);
  const puedeActualizar = usuario && areaActual && usuario.rol_id === areaActual.id;
  const siguienteArea = areasTarea[idxAreaActual + 1];

  // Colores de barra según estado SOLO para el área actual
  const getSegmentColor = (idx) => {
    if (idx < idxAreaActual) return '#2ecc71'; // verde (completado)
    if (idx > idxAreaActual) return '#eee'; // gris claro (pendiente)
    // área actual
    if (tarea.estado === 'Pendiente') return '#e74c3c';
    if (tarea.estado === 'En proceso') return '#f39c12';
    if (tarea.estado === 'Finalizada') return '#2ecc71';
    return '#e74c3c';
  };

  // Lógica de estado global por áreas responsables
  const getEstadoGlobal = () => {
    const hist = historial || [];
    if (areasTarea.length === 0) return { texto: 'Sin áreas', color: '#888' };
    const estadosPorArea = areasTarea.map(area => {
      const obs = hist.filter(h => h.area === area.nombre);
      if (obs.length === 0) return null;
      return obs[obs.length - 1].estado || null;
    });
    if (estadosPorArea.every(e => e === null)) return { texto: 'Pendiente', color: '#888' };
    const estadosNoNull = estadosPorArea.filter(e => e !== null);
    if (estadosNoNull.every(e => e === 'Finalizada')) return { texto: 'Finalizado', color: '#2ecc71' };
    if (estadosNoNull.some(e => e === 'Pendiente' || e === 'En proceso')) return { texto: 'En proceso', color: '#f39c12' };
    return { texto: 'Pendiente', color: '#888' };
  };

  return (
    <div>
      <h1>Detalle de Tarea</h1>
      {/* Estado global visual */}
      <div style={{marginBottom: 10}}>
        <span style={{background: getEstadoGlobal().color, color: '#fff', padding: '2px 10px', borderRadius: 8}}>
          Estado global: {getEstadoGlobal().texto}
        </span>
      </div>
      {/* Mensajes de éxito o error */}
      {success
        ? <p style={{color: 'green'}}>Tarea actualizada correctamente.</p>
        : (error && <p style={{color: 'red'}}>{error}</p>)}
      <button onClick={() => { navigate('/'); window.location.reload(); }}>Regresar</button>
      {editando ? (
        <form onSubmit={async (e) => {
          e.preventDefault();
          setError('');
          setSuccess(false);
          try {
            await api.put(`/api/tareas/${id}`,
              {
                titulo: form.titulo,
                descripcion: form.descripcion,
                estado: form.estado,
                fecha_entrega: form.fecha_entrega,
                area_id: tarea.area_actual_id,
                comentario: form.observacion
              },
              {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
              }
            );
            setEditando(false);
            setSuccess(true);
            // Recargar tarea e historial
            const res = await api.get(`/api/tareas/0`);
            const t = res.data.find(t => t.id === Number(id));
            setTarea(t);
            setForm(f => ({ ...f, observacion: '' }));
            const hist = await api.get(`/api/tareas/${id}/historial`);
            setHistorial(hist.data);
          } catch (err) {
            setError(err.response?.data?.error || 'Error al actualizar la tarea');
          }
        }} style={{marginTop: 20, border: '1px solid #ccc', padding: 12, borderRadius: 8}}>
          <label><b>Título:</b><br />
            <input type="text" value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
          </label><br />
          <label><b>Descripción:</b><br />
            <textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} />
          </label><br />
          <label><b>Estado:</b><br />
            <select value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value })}>
              <option value="Pendiente" disabled={!puedeRetroceder && (form.estado === 'En proceso' || form.estado === 'Finalizada')}>Pendiente</option>
              <option value="En proceso" disabled={!puedeRetroceder && form.estado === 'Finalizada'}>En proceso</option>
              <option value="Finalizada">Finalizada</option>
            </select>
          </label><br />
          <label><b>Fecha de entrega (opcional):</b><br />
            <input type="date" value={form.fecha_entrega || ''} onChange={e => setForm({ ...form, fecha_entrega: e.target.value })} />
          </label><br />
          <label><b>Área actual:</b><br />
            <input type="text" value={areaActual ? areaActual.nombre : tarea.area_actual_id} disabled />
          </label><br />
          <label><b>Observación:</b><br />
            <textarea value={form.observacion} onChange={e => setForm({ ...form, observacion: e.target.value })} />
          </label><br />
          <button type="submit">Guardar</button>
          <button type="button" onClick={() => setEditando(false)}>Cancelar</button>
          {error && <p style={{color: 'red'}}>{error}</p>}
        </form>
      ) : (
        <div>
          <p><b>Título:</b> {tarea.titulo}</p>
          <p><b>Descripción:</b> {tarea.descripcion}</p>
          <p><b>Estado:</b> {tarea.estado}</p>
          <p><b>Fecha de entrega:</b> {tarea.fecha_entrega || <span style={{color:'#888'}}>Sin fecha</span>}</p>
          <p><b>Área actual:</b> {areaActual ? areaActual.nombre : tarea.area_actual_id}</p>
          {puedeEditar && <button onClick={() => setEditando(true)}>Editar</button>}
          {puedeEliminar && <button onClick={handleDelete} style={{marginLeft: 10, color: 'red'}}>Eliminar</button>}
        </div>
      )}
      {/* Formulario para cambiar estado/área y agregar observación */}
      {puedeActualizar && (
        <form onSubmit={async (e) => {
          e.preventDefault();
          setError('');
          setSuccess(false);
          try {
            await api.put(`/api/tareas/${id}`,
              {
                titulo: form.titulo,
                descripcion: form.descripcion,
                estado: form.estado,
                fecha_entrega: form.fecha_entrega,
                area_id: tarea.area_actual_id,
                comentario: form.observacion
              },
              {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
              }
            );
            setEditando(false);
            setSuccess(true);
            // Recargar tarea e historial
            const res = await api.get(`/api/tareas/0`);
            const t = res.data.find(t => t.id === Number(id));
            setTarea(t);
            setForm(f => ({ ...f, observacion: '' }));
            const hist = await api.get(`/api/tareas/${id}/historial`);
            setHistorial(hist.data);
          } catch (err) {
            setError(err.response?.data?.error || 'Error al actualizar la tarea');
          }
        }} style={{marginTop: 20, border: '1px solid #ccc', padding: 12, borderRadius: 8}}>
          <b>Cambiar estado y agregar observación:</b><br />
          <label>Estado:<br />
            <select value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value })}>
              <option value="Pendiente" disabled={!puedeRetroceder && (form.estado === 'En proceso' || form.estado === 'Finalizada')}>Pendiente</option>
              <option value="En proceso" disabled={!puedeRetroceder && form.estado === 'Finalizada'}>En proceso</option>
              <option value="Finalizada">Finalizada</option>
            </select>
          </label>
          {siguienteArea && (
            <button type="button" style={{marginLeft: 10}} onClick={() => setForm(f => ({ ...f, area_actual_id: siguienteArea.id }))}>
              Avanzar a {siguienteArea.nombre}
            </button>
          )}
          <br />
          <label>Observación:<br />
            <textarea
              placeholder="Observación"
              value={form.observacion}
              onChange={e => setForm({ ...form, observacion: e.target.value })}
              style={{width: '100%', marginTop: 8}}
            />
          </label>
          <br />
          <button type="submit">Guardar cambios</button>
        </form>
      )}
      {/* Barra de avance con color según estado */}
      <div style={{marginTop: 30}}>
        <h3>Progreso de la tarea</h3>
        <div style={{width: 320}}>
          <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 2}}>
            {areasTarea.map(area => (
              <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 11}}>{area.nombre}</span>
            ))}
          </div>
          <div style={{ display: 'flex', height: 18, borderRadius: 9, overflow: 'hidden', border: '1px solid #ccc' }}>
            {areasTarea.map((area, idx) => (
              <div
                key={area.id}
                style={{
                  flex: 1,
                  background: getSegmentColor(idx),
                  transition: 'background 0.3s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontWeight: 'bold',
                  fontSize: 12,
                }}
              >
                {idx < idxAreaActual ? '✔' : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Tabla de avance por área y observaciones */}
      <div style={{marginTop: 30}}>
        <h3>Avance por área y observaciones</h3>
        <table style={{width: '100%', borderCollapse: 'collapse', marginBottom: 20}}>
          <thead>
            <tr>
              <th style={{textAlign: 'left', padding: 8}}>Área</th>
              <th style={{textAlign: 'left', padding: 8}}>Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {areasTarea.map(area => (
              <tr key={area.id}>
                <td style={{padding: 8}}>{area.nombre}</td>
                <td style={{padding: 8}}>
                  <ul style={{margin: 0, paddingLeft: 16}}>
                    {historial.filter(h => h.area === area.nombre).length === 0 && <li style={{color: '#888'}}>Sin observaciones</li>}
                    {historial.filter(h => h.area === area.nombre).map(h => (
                      <li key={h.id}>
                        <b>{new Date(h.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} - {h.usuario}:</b> {h.estado}<br />
                        {h.comentario}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Historial de observaciones */}
      <div style={{marginTop: 30}}>
        <h3>Historial de la tarea</h3>
        {historial.length === 0 && <p>No hay observaciones aún.</p>}
        <ul>
          {historial.map(h => (
            <li key={h.id}>
              <b>{new Date(h.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} - {h.usuario} ({h.area}):</b> {h.estado} <br />
              {h.comentario}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default TareaDetalle; 
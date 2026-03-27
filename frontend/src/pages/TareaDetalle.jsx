import React, { useEffect, useState } from 'react';
import '../styles/tables.css';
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
  const [form, setForm] = useState({ titulo: '', descripcion: '', estado: '', area_actual_id: '', observacion: '', fecha_entrega: '', maquina_equipo: '' });
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionVisible, setMentionVisible] = useState(false);
  const [mentionPos, setMentionPos] = useState({ top: 0, left: 8 });
  const textareaRef = React.useRef(null);
  const [selectedMentions, setSelectedMentions] = useState([]); // area ids
  const [selectedUserMentions, setSelectedUserMentions] = useState([]); // user ids
  const [usersList, setUsersList] = useState([]);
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
  const puedeRetroceder = usuario && (rolesRetroceso.includes(usuario.rol_id) || (usuario.email && String(usuario.email).toLowerCase() === 'coordinador.operativo@airecomed.com'));

  useEffect(() => {
    api.get(`/api/tareas/0`)
      .then(res => {
        const t = res.data.find(t => t.id === Number(id));
        setTarea(t);
        if (t) setForm({ titulo: t.titulo, descripcion: t.descripcion || '', estado: t.estado, area_actual_id: t.area_actual_id || '', observacion: '', fecha_entrega: t.fecha_entrega || '', maquina_equipo: t.maquina_equipo || t.maquina || '' });
      })
      .catch(() => setError('Error al cargar la tarea'));
    api.get(`/api/tareas/${id}/historial`).then(res => setHistorial(res.data)).catch(() => setHistorial([]));

    // Intentar cargar lista de usuarios para autocompletado de menciones (fall back silencioso si no autorizado)
    try {
      const token = localStorage.getItem('token');
      if (token) {
        api.get('/api/usuarios', { headers: { Authorization: `Bearer ${token}` } })
          .then(r => setUsersList(Array.isArray(r.data) ? r.data : []))
          .catch(() => setUsersList([]));
      }
    } catch (e) {
      setUsersList([]);
    }

    // Marcar como vista al abrir la tarea (si hay un usuario autenticado)
    const usuarioLocal = JSON.parse(localStorage.getItem('usuario'));
    const token = localStorage.getItem('token');
    if (usuarioLocal && token) {
      api.post(`/api/tareas/${id}/visto`, {}, { headers: { Authorization: `Bearer ${token}` } })
        .then(() => {
          // recargar historial para reflejar el cambio que agrega el chulo
          api.get(`/api/tareas/${id}/historial`).then(res => setHistorial(res.data)).catch(() => {});
          // actualizar contador de notificaciones globalmente
          api.get('/api/notifications').then(r => {
            try {
              window.dispatchEvent(new CustomEvent('notificationsUpdated', { detail: { count: r.data.count || 0 } }));
            } catch (e) {}
          }).catch(() => {});
        })
        .catch(() => {
          // no bloquear la vista si falla
        });
    }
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

  const handleArchive = async () => {
    if (!window.confirm('¿Deseas archivar esta tarea? (Se ocultará de los listados)')) return;
    try {
      const token = localStorage.getItem('token');
      await api.put(`/api/tareas/${id}/archive`, {}, { headers: { Authorization: `Bearer ${token}` } });
      navigate('/');
      window.location.reload();
    } catch (err) {
      console.error('Archive error', err);
      if (!err.response) {
        setError('Error de red al intentar archivar (sin respuesta del servidor)');
      } else if (err.response.status === 401) {
        setError('No autorizado. Por favor inicia sesión o renueva tu sesión.');
      } else if (err.response.status === 404) {
        setError('Ruta de archivado no encontrada en el servidor (reinicia el backend).');
      } else {
        setError(err.response?.data?.error || `Error al archivar la tarea (status ${err.response?.status})`);
      }
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
          // Validar observación: mínimo 5 caracteres
          if (!form.observacion || String(form.observacion).trim().length < 5) {
            setError('La observación debe tener al menos 5 caracteres antes de guardar');
            return;
          }
    try {
      // Preferir las menciones seleccionadas mediante el dropdown (más fiable)
      let mentions = Array.isArray(selectedMentions) && selectedMentions.length > 0 ? selectedMentions : [];
      let mentions_users = Array.isArray(selectedUserMentions) && selectedUserMentions.length > 0 ? selectedUserMentions : [];
      // Si no hay menciones de áreas seleccionadas, hacer un fallback por texto
      if (!mentions || mentions.length === 0) {
        const obsNorm = normalize(form.observacion || '');
        mentions = AREAS.filter(a => obsNorm.includes('@' + normalize(a.nombre || ''))).map(a => a.id);
      }
      // Fallback simple para usuarios: buscar por nombre simple si no hay selección (no es obligatorio)
      if (!mentions_users || mentions_users.length === 0) {
        const text = (form.observacion || '').toLowerCase();
        usersList.forEach(u => {
          try {
            if (u && u.nombre && text.includes('@' + String(u.nombre).toLowerCase())) mentions_users.push(u.id);
          } catch (e) {}
        });
      }
      console.log('DEBUG: mentions_areas detectadas ->', mentions);
      const payload = {
        titulo: form.titulo,
        descripcion: form.descripcion,
        estado: form.estado,
        fecha_entrega: form.fecha_entrega,
        maquina_equipo: form.maquina_equipo,
        area_id: tarea.area_actual_id,
        comentario: form.observacion,
        mentions_areas: mentions,
        mentions_users: mentions_users
      };
      console.log('DEBUG: PUT /api/tareas payload ->', payload);
      await api.put(`/api/tareas/${id}`,
        {
          ...payload
        },
        {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }
      );
      setEditando(false);
      setSuccess(true);
      // ocultar sugerencias/mensaje de debug tras guardar
      setMentionVisible(false);
      setMentionQuery('');
      // Notificar a otras vistas que cambió el estado de notificaciones
      try {
        const token = localStorage.getItem('token');
        const nc = await api.get('/api/notifications', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.data).catch(() => ({ count: 0 }));
        window.dispatchEvent(new CustomEvent('notificationsUpdated', { detail: { count: nc.count || 0 } }));
      } catch (e) {}
      // Recargar tarea e historial
      const res = await api.get(`/api/tareas/0`);
      const t = res.data.find(t => t.id === Number(id));
      setTarea(t);
      setForm(f => ({ ...f, observacion: '' }));
      // limpiar menciones seleccionadas después de guardar
      setSelectedMentions([]);
      setSelectedUserMentions([]);
      const hist = await api.get(`/api/tareas/${id}/historial`);
      setHistorial(hist.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al actualizar la tarea');
    }
  };

  // Handler para detectar @ y mostrar sugerencias de áreas
  const handleObservacionChange = (e) => {
    const v = e.target.value;
    setForm(f => ({ ...f, observacion: v }));
    // Usar la posición del caret para buscar el token @ antes del caret
    const ta = textareaRef.current;
    const selEnd = ta ? ta.selectionEnd : v.length;
    const beforeCaret = v.substring(0, selEnd);
    const match = beforeCaret.match(/@([^\s@]*)$/);
    if (match) {
      const q = match[1] || '';
      // guardar la query normalizada para comparar sin acentos ni mayúsculas
      setMentionQuery(normalize(q));
      setMentionVisible(true);
      // calcular posición del caret para mostrar el dropdown cerca
      try {
        if (ta) {
          const taRect = ta.getBoundingClientRect();
          const sel = selEnd;
          // crear espejo con estilos relevantes y posicionarlo sobre el textarea
          const div = document.createElement('div');
          const taStyle = getComputedStyle(ta);
          div.style.whiteSpace = 'pre-wrap';
          div.style.wordWrap = 'break-word';
          div.style.position = 'absolute';
          div.style.visibility = 'hidden';
          div.style.boxSizing = taStyle.boxSizing;
          div.style.width = taRect.width + 'px';
          div.style.fontFamily = taStyle.fontFamily;
          div.style.fontSize = taStyle.fontSize;
          div.style.fontWeight = taStyle.fontWeight;
          div.style.lineHeight = taStyle.lineHeight;
          // asegurar padding similar
          div.style.padding = taStyle.padding || '0px';
          div.style.margin = '0px';
          div.style.border = '0';
          div.style.letterSpacing = taStyle.letterSpacing;
          // colocar el espejo exactamente donde está el textarea en la página
          div.style.left = (taRect.left + window.scrollX) + 'px';
          div.style.top = (taRect.top + window.scrollY) + 'px';
          // copy the text up to caret
          const textBefore = beforeCaret;
          div.textContent = textBefore;
          const span = document.createElement('span');
          span.textContent = '\u200B';
          div.appendChild(span);
          document.body.appendChild(div);
          const spanRect = span.getBoundingClientRect();
          // Position the dropdown using viewport coords (fixed)
          let left = Math.max(8, spanRect.left);
          let top = spanRect.top + (parseFloat(taStyle.lineHeight) || parseFloat(taStyle.fontSize) || 14) + 6;
          // clamp to viewport so it doesn't render fuera
          const maxLeft = Math.max(8, window.innerWidth - 220);
          left = Math.min(left, maxLeft);
          const maxTop = Math.max(8, window.innerHeight - 160);
          top = Math.min(top, maxTop);
          setMentionPos({ left, top });
          document.body.removeChild(div);
        }
      } catch (e) {
        // ignore positioning errors
      }
    } else {
      setMentionVisible(false);
      setMentionQuery('');
    }
  };

  const insertMention = (area) => {
    // Reemplazar el token @... al final por @AreaNombre 
    const v = form.observacion || '';
    const newVal = v.replace(/@([\p{L}0-9 _-]*)$/u, '@' + area.nombre + ' ');
    setForm(f => ({ ...f, observacion: newVal }));
    setMentionVisible(false);
    setMentionQuery('');
    // Añadir al conjunto de menciones seleccionadas
    setSelectedMentions(prev => Array.from(new Set([...(prev || []), area.id])));
  };

  const insertUserMention = (user) => {
    const v = form.observacion || '';
    const newVal = v.replace(/@([\p{L}0-9 _-]*)$/u, '@' + user.nombre + ' ');
    setForm(f => ({ ...f, observacion: newVal }));
    setMentionVisible(false);
    setMentionQuery('');
    setSelectedUserMentions(prev => Array.from(new Set([...(prev || []), user.id])));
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

  // Helpers para normalizar y resolver área desde una entrada de historial
  const normalize = (s) => {
    if (!s && s !== '') return '';
    try {
      return String(s).normalize('NFD').replace(/[ -\u036f]/g, '').toLowerCase();
    } catch {
      return String(s).toLowerCase();
    }
  };

  const resolveAreaFromHistEntry = (h) => {
    if (!h) return undefined;
    if (h.area) return h.area;
    if (h.area_nombre) return h.area_nombre;
    if (h.usuario) {
      const betweenParens = String(h.usuario).match(/\(([^)]+)\)/);
      if (betweenParens && betweenParens[1]) return betweenParens[1].trim();
      const m = String(h.usuario).match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
      if (m && m[1]) return undefined; // no tenemos mapa de emails aquí
    }
    return undefined;
  };

  // Renderiza la barra de avance tal como en SeguimientoPublico
  const renderBarraAvance = (tareaLocal) => {
    const areas = tareaLocal.areas_responsables && tareaLocal.areas_responsables.length > 0
      ? AREAS.filter(a => tareaLocal.areas_responsables.includes(a.id))
      : AREAS;
    if (areas.length === 0) return <span style={{color:'#888'}}>Sin áreas</span>;
    const hist = historial || [];
    const estadosPorArea = [];
    const checkedPorArea = [];
    areas.forEach(area => {
      const areaNorm = normalize(area.nombre);
      const obs = hist.filter(h => {
        const resolved = resolveAreaFromHistEntry(h) || '';
        return normalize(resolved) === areaNorm;
      });
      if (obs.length === 0) {
        estadosPorArea.push('Pendiente');
        checkedPorArea.push(false);
      } else {
        const anyVisto = obs.some(o => (o && o.comentario && /visto/i.test(String(o.comentario))));
        checkedPorArea.push(!!anyVisto);
        const ultimo = obs[0] || obs[obs.length - 1];
        const estadoRaw = (ultimo && (ultimo.estado || ultimo.estado_tarea || ultimo.estado_actual)) || '';
        const estadoNorm = String(estadoRaw || '').trim();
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
    const porcentaje = Math.round((estadosPorArea.filter(e => e === 'Finalizada').length / areas.length) * 100);
    return (
      <div style={{width: 320}}>
        <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 2}}>
          {areas.map(area => (
            <span key={area.id} style={{flex: 1, textAlign: 'center', fontSize: 11}}>{area.nombre}</span>
          ))}
        </div>
          <div style={{ display: 'flex', height: 18, borderRadius: 9, overflow: 'visible', border: '1px solid #ccc' }}>
          {estadosPorArea.map((estado, idx) => (
            <div
              key={areas[idx].id}
              style={{
                flex: 1,
                background: getSegmentColor(estado),
                transition: 'background 0.3s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontWeight: 'bold',
                fontSize: 18,
              }}
            >
                {checkedPorArea[idx] ? '✔' : ''}
                {(() => {
                  const notifsForTask = (historial && historial.notifications) ? historial.notifications : [];
                  // The TareaDetalle uses notifications fetched elsewhere — we rely on global window event to refresh lists; skip here
                  return null;
                })()}
            </div>
          ))}
        </div>
        <div style={{textAlign: 'right', fontSize: 12, marginTop: 2}}>
          <b>{porcentaje}%</b>
        </div>
      </div>
    );
  };

  // Lógica de estado global por áreas responsables (alineada con SeguimientoPublico)
  const getEstadoGlobal = (tareaLocal) => {
    const areas = tareaLocal.areas_responsables && tareaLocal.areas_responsables.length > 0
      ? AREAS.filter(a => tareaLocal.areas_responsables.includes(a.id))
      : AREAS;
    const hist = historial || [];
    if (areas.length === 0) return { texto: 'Sin áreas', color: '#888' };
    const estados = areas.map(area => {
      const areaNorm = normalize(area.nombre);
      const obs = hist.filter(h => normalize(resolveAreaFromHistEntry(h) || '') === areaNorm);
      if (obs.length === 0) return 'Pendiente';
      const ultimo = obs[0] || obs[obs.length - 1];
      const estadoRaw = (ultimo && (ultimo.estado || ultimo.estado_tarea || ultimo.estado_actual)) || 'Pendiente';
      const estadoNorm = String(estadoRaw || '').trim();
      if (/finaliz/i.test(estadoNorm)) return 'Finalizada';
      if (/en\s*proceso|proceso|procesando|enproceso/i.test(estadoNorm)) return 'En proceso';
      if (/pendiente|pend/i.test(estadoNorm)) return 'Pendiente';
      return estadoNorm || 'Pendiente';
    });
    if (estados.every(e => e === null || e === 'Pendiente')) return { texto: 'Pendiente', color: '#888' };
    if (estados.every(e => e === 'Finalizada')) return { texto: 'Finalizada', color: '#2ecc71' };
    return { texto: 'En proceso', color: '#f39c12' };
  };

  return (
    <div>
      <h1>Detalle de Tarea</h1>
      {/* debug badge removed */}
      {/* Estado global visual */}
      <div style={{marginBottom: 10}}>
        <span style={{background: getEstadoGlobal(tarea).color, color: '#fff', padding: '2px 10px', borderRadius: 8}}>
          Estado global: {getEstadoGlobal(tarea).texto}
        </span>
      </div>
      {/* Mensajes de éxito o error */}
      {success
        ? <p style={{color: 'green'}}>Tarea actualizada correctamente.</p>
        : (error && <p style={{color: 'red'}}>{error}</p>)}
      <button
        onClick={() => {
          // Cuando estamos editando, no permitir regresar si la observación no cumple el mínimo
          if (editando && (!form.observacion || String(form.observacion).trim().length < 5)) {
            setError('La observación debe tener al menos 5 caracteres antes de salir');
            return;
          }
          navigate('/');
          window.location.reload();
        }}
        disabled={editando && (!form.observacion || String(form.observacion).trim().length < 5)}
      >Regresar</button>
      {editando ? (
        <form onSubmit={handleEdit} style={{marginTop: 20, border: '1px solid #ccc', padding: 12, borderRadius: 8}}>
            <label><b>Título:</b><br />
            <input type="text" value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
          </label><br />
          <label><b>Máquina / Equipo (opcional):</b><br />
            <input type="text" value={form.maquina_equipo || ''} onChange={e => setForm({ ...form, maquina_equipo: e.target.value })} />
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
          <label><b>Descripción:</b><br />
            <textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} style={{width: '100%', minHeight: 100}} />
          </label><br />
          <label><b>Observación:</b><br />
            <div style={{position: 'relative'}}>
              <textarea ref={textareaRef} value={form.observacion} onChange={handleObservacionChange} onKeyUp={handleObservacionChange} onClick={handleObservacionChange} style={{width: '100%', minHeight: 140}} />
              {mentionVisible && (
                <div style={{position: 'fixed', left: mentionPos.left, top: mentionPos.top, background: '#fff', border: '1px solid #ddd', borderRadius: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.08)', zIndex: 10000, minWidth: 200, maxWidth: 320}}>
                  <div style={{padding: 6, borderBottom: '1px solid #eee', fontSize: 13, color: '#444'}}>Buscar: <b>{mentionQuery}</b></div>
                  <div style={{maxHeight: 200, overflow: 'auto'}}>
                  {(() => {
                    const areaMatches = AREAS.filter(a => normalize(a.nombre).includes(normalize(mentionQuery || ''))).map(a => ({ type: 'area', item: a }));
                    const userMatches = (usersList || []).filter(u => String(u.nombre || '').toLowerCase().includes(String(mentionQuery || '').toLowerCase())).map(u => ({ type: 'user', item: u }));
                    const merged = [...areaMatches, ...userMatches];
                    if (!merged || merged.length === 0) {
                      return <div style={{padding: 8, color: '#666'}}>No hay coincidencias</div>;
                    }
                    return merged.map(m => (
                      m.type === 'area' ? (
                        <div key={`area-${m.item.id}`} style={{padding: 8, cursor: 'pointer'}} onClick={() => insertMention(m.item)}>{m.item.nombre}</div>
                      ) : (
                        <div key={`user-${m.item.id}`} style={{padding: 8, cursor: 'pointer'}} onClick={() => insertUserMention(m.item)}>{m.item.nombre} <span style={{color:'#888', fontSize:12}}>({m.item.email})</span></div>
                      )
                    ));
                  })()}
                  </div>
                </div>
              )}
            </div>
          </label><br />
          <button type="submit" disabled={!form.observacion || String(form.observacion).trim().length < 5}>Guardar</button>
          <button type="button" onClick={() => {
            if (!form.observacion || String(form.observacion).trim().length < 5) {
              setError('La observación debe tener al menos 5 caracteres antes de cancelar');
              return;
            }
            setEditando(false);
          }} disabled={!form.observacion || String(form.observacion).trim().length < 5}>Cancelar</button>
          {error && <p style={{color: 'red'}}>{error}</p>}
        </form>
      ) : (
        <div>
          <p><b>Título:</b> {tarea.titulo}</p>
          <p><b>Descripción:</b> {tarea.descripcion}</p>
          <p><b>Estado:</b> {tarea.estado}</p>
          <p><b>Fecha de entrega:</b> {tarea.fecha_entrega || <span style={{color:'#888'}}>Sin fecha</span>}</p>
          <p><b>Máquina / Equipo:</b> {tarea.maquina_equipo || tarea.maquina || tarea.equipo || <span style={{color:'#888'}}>No aplica</span>}</p>
          <p><b>Área actual:</b> {areaActual ? areaActual.nombre : tarea.area_actual_id}</p>
          {puedeEditar && <button onClick={() => setEditando(true)}>Editar</button>}
          {puedeEliminar && <button onClick={handleDelete} style={{marginLeft: 10, color: 'red'}}>Eliminar</button>}
          {getEstadoGlobal(tarea).texto === 'Finalizada' && (
            <button onClick={handleArchive} style={{marginLeft: 10, background: '#2ecc71', color: '#fff'}}>Archivar</button>
          )}
        </div>
      )}
      {/* El formulario para cambiar estado y agregar observación fue removido por solicitud del usuario. */}
      {/* Barra de avance con color según estado (alineada con SeguimientoPublico) */}
      <div style={{marginTop: 30}}>
        <h3>Progreso de la tarea</h3>
        {renderBarraAvance(tarea)}
      </div>
      {/* Tabla de avance por área y observaciones */}
      <div style={{marginTop: 30}}>
        <h3>Avance por área y observaciones</h3>
        <table className="shared-table" style={{marginBottom: 20}}>
          <thead>
            <tr>
              <th className="shared-th" style={{width: '20%'}}>Área</th>
              <th className="shared-th">Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {areasTarea.map((area, idx) => (
              <tr key={area.id} style={idx === 0 ? {} : { borderTop: '1px solid #e5e7eb' }}>
                <td className="shared-td" style={{width: '20%'}}>{area.nombre}</td>
                <td className="shared-td">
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
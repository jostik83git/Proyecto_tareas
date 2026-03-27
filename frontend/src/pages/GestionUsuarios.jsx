import React, { useEffect, useState } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

const rolesNombres = {
  1: 'Director Operativo',
  2: 'Coordinador Operativo',
  3: 'Director Comercial',
  4: 'Coordinador Comercial',
  5: 'Auxiliar Comercial/Almacén',
  6: 'Gerencia',
  7: 'Contabilidad',
};

function GestionUsuarios() {
  const usuario = JSON.parse(localStorage.getItem('usuario'));
  const rolesPermitidos = [1, 3, 6];
  const puedeGestionar = usuario && rolesPermitidos.includes(Number(usuario.rol_id));
  const [usuarios, setUsuarios] = useState([]);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState({ nombre: '', email: '', rol_id: 1, password: '' });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (puedeGestionar) cargarUsuarios();
    // eslint-disable-next-line
  }, []);

  const cargarUsuarios = () => {
    setCargando(true);
    api.get('/api/usuarios', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then(res => setUsuarios(res.data))
      .catch(() => setError('Error al cargar usuarios'))
      .finally(() => setCargando(false));
  };

  const iniciarEdicion = (u) => {
    setEditandoId(u.id);
    setForm({ nombre: u.nombre, email: u.email, rol_id: u.rol_id, password: '' });
    setMensaje('');
    setError('');
  };

  const crearUsuario = async () => {
    setError('');
    setMensaje('');
    if (!form.nombre || !form.email || !form.password) {
      setError('Nombre, email y contraseña son obligatorios para crear un usuario');
      return;
    }
    try {
      await api.post('/api/usuarios', { ...form, rol_id: Number(form.rol_id) }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      setMensaje('Usuario creado correctamente');
      setForm({ nombre: '', email: '', rol_id: 1, password: '' });
      cargarUsuarios();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al crear usuario');
    }
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    setForm({ nombre: '', email: '', rol_id: 1, password: '' });
    setMensaje('');
    setError('');
  };

  const guardarEdicion = async (id) => {
    setError('');
    setMensaje('');
    try {
      await api.put(`/api/usuarios/${id}`, { ...form, rol_id: Number(form.rol_id) }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      setMensaje('Usuario actualizado correctamente');
      setEditandoId(null);
      cargarUsuarios();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al actualizar usuario');
    }
  };

  const eliminarUsuario = async (id) => {
    if (!window.confirm('¿Seguro que deseas eliminar este usuario?')) return;
    setError('');
    setMensaje('');
    try {
      await api.delete(`/api/usuarios/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      setMensaje('Usuario eliminado correctamente');
      cargarUsuarios();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al eliminar usuario');
    }
  };

  if (!puedeGestionar) return <div style={{padding: 24}}>No tienes permiso para acceder a la gestión de usuarios.</div>;

  return (
    <div style={{maxWidth: 980, margin: '32px auto', padding: 20, background: '#fafafa', borderRadius: 10, border: '1px solid #e6e9ee', boxShadow: '0 2px 6px rgba(0,0,0,0.03)'}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: 16}}>
        <button onClick={() => navigate(-1)} style={{padding:'6px 10px', borderRadius:6, border:'1px solid #cbd5e1', background:'#fff'}}>← Regresar</button>
        <h2 style={{margin:0}}>Gestión de usuarios</h2>
        <div />
      </div>

      <div style={{marginTop: 8, marginBottom: 18, padding: 14, borderRadius: 8, background: '#fff', border: '1px solid #e6eef8'}}>
        <h3 style={{marginTop:0, marginBottom: 8}}>Crear nuevo usuario</h3>
        <div style={{display:'flex', gap:12, alignItems:'center', flexWrap:'wrap'}}>
          <input placeholder='Nombre' value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} style={{padding:8, minWidth:180, flex: '1 1 220px', border:'1px solid #d1d5db', borderRadius:6}} />
          <input placeholder='Email' value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} style={{padding:8, minWidth:200, flex: '1 1 260px', border:'1px solid #d1d5db', borderRadius:6}} />
          <select value={form.rol_id} onChange={e => setForm(f => ({ ...f, rol_id: Number(e.target.value) }))} style={{padding:8, border:'1px solid #d1d5db', borderRadius:6}}>
            {Object.entries(rolesNombres).map(([id, nombre]) => (
              <option key={id} value={id}>{nombre}</option>
            ))}
          </select>
          <input type='password' placeholder='Contraseña' value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} style={{padding:8, minWidth:160, border:'1px solid #d1d5db', borderRadius:6}} />
          <button onClick={crearUsuario} style={{background:'#1976d2', color:'#fff', padding:'8px 14px', borderRadius:6, border:'none'}}>Crear</button>
        </div>
      </div>
      {cargando ? <div>Cargando...</div> : (
        <div style={{overflowX: 'auto', marginTop: 12}}>
          <table style={{width: '100%', borderCollapse: 'collapse', marginTop: 8, background: '#fff', borderRadius: 6, overflow: 'hidden'}}>
            <thead style={{background: '#f1f5f9'}}>
              <tr>
                <th style={{textAlign: 'left', padding: 12, borderBottom: '1px solid #e6eef8'}}>ID</th>
                <th style={{textAlign: 'left', padding: 12, borderBottom: '1px solid #e6eef8'}}>Nombre</th>
                <th style={{textAlign: 'left', padding: 12, borderBottom: '1px solid #e6eef8'}}>Email</th>
                <th style={{textAlign: 'left', padding: 12, borderBottom: '1px solid #e6eef8'}}>Rol</th>
                <th style={{textAlign: 'center', padding: 12, borderBottom: '1px solid #e6eef8'}}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map(u => (
                <tr key={u.id} style={{background: editandoId === u.id ? '#e9f6ff' : 'transparent'}}>
                  <td style={{padding: 10, borderBottom: '1px solid #f1f5f9', width: 60}}>{u.id}</td>
                  <td style={{padding: 10, borderBottom: '1px solid #f1f5f9'}}>
                    {editandoId === u.id ? (
                      <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} style={{padding:8, width:'100%', border:'1px solid #d1d5db', borderRadius:6}} />
                    ) : <span style={{fontWeight:500}}>{u.nombre}</span>}
                  </td>
                  <td style={{padding: 10, borderBottom: '1px solid #f1f5f9', wordBreak:'break-all'}}>
                    {editandoId === u.id ? (
                      <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} style={{padding:8, width:'100%', border:'1px solid #d1d5db', borderRadius:6}} />
                    ) : u.email}
                  </td>
                  <td style={{padding: 10, borderBottom: '1px solid #f1f5f9'}}>
                    {editandoId === u.id ? (
                      <select value={form.rol_id} onChange={e => setForm(f => ({ ...f, rol_id: Number(e.target.value) }))} style={{padding:8, border:'1px solid #d1d5db', borderRadius:6}}>
                        {Object.entries(rolesNombres).map(([id, nombre]) => (
                          <option key={id} value={id}>{nombre}</option>
                        ))}
                      </select>
                    ) : rolesNombres[u.rol_id]}
                  </td>
                  <td style={{padding: 10, borderBottom: '1px solid #f1f5f9', textAlign:'center'}}>
                    {editandoId === u.id ? (
                      <div style={{display:'flex', justifyContent:'center', gap:8}}>
                        <input type="password" placeholder="Nueva contraseña (opcional)" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} style={{padding:8, border:'1px solid #d1d5db', borderRadius:6}} />
                        <button onClick={() => guardarEdicion(u.id)} style={{background:'#16a34a', color:'#fff', padding:'8px 10px', borderRadius:6, border:'none'}}>Guardar</button>
                        <button onClick={cancelarEdicion} style={{padding:'8px 10px', borderRadius:6, border:'1px solid #cbd5e1'}}>Cancelar</button>
                      </div>
                    ) : (
                      <div style={{display:'flex', justifyContent:'center', gap:8}}>
                        <button onClick={() => iniciarEdicion(u)} style={{padding:'6px 10px', borderRadius:6, border:'1px solid #cbd5e1', background:'#fff'}}>Editar</button>
                        <button onClick={() => eliminarUsuario(u.id)} style={{padding:'6px 10px', borderRadius:6, border:'1px solid #fca5a5', background:'#fff', color:'#b91c1c'}}>Eliminar</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {mensaje && <div style={{color:'green', marginTop:16}}>{mensaje}</div>}
      {error && <div style={{color:'red', marginTop:16}}>{error}</div>}
    </div>
  );
}

export default GestionUsuarios; 
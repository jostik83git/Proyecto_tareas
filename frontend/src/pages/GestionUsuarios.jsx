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
    <div style={{maxWidth: 900, margin: '40px auto', padding: 24, background: '#f8f8f8', borderRadius: 8, border: '1px solid #ddd'}}>
      <button onClick={() => navigate(-1)} style={{marginBottom: 16}}>&larr; Regresar</button>
      <h2>Gestión de usuarios</h2>
      {cargando ? <div>Cargando...</div> : (
        <table style={{width: '100%', borderCollapse: 'collapse', marginTop: 20}}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Nombre</th>
              <th>Email</th>
              <th>Rol</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map(u => (
              <tr key={u.id} style={{background: editandoId === u.id ? '#e3f2fd' : 'transparent'}}>
                <td>{u.id}</td>
                <td>
                  {editandoId === u.id ? (
                    <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} />
                  ) : u.nombre}
                </td>
                <td>
                  {editandoId === u.id ? (
                    <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                  ) : u.email}
                </td>
                <td>
                  {editandoId === u.id ? (
                    <select value={form.rol_id} onChange={e => setForm(f => ({ ...f, rol_id: Number(e.target.value) }))}>
                      {Object.entries(rolesNombres).map(([id, nombre]) => (
                        <option key={id} value={id}>{nombre}</option>
                      ))}
                    </select>
                  ) : rolesNombres[u.rol_id]}
                </td>
                <td>
                  {editandoId === u.id ? (
                    <>
                      <input type="password" placeholder="Nueva contraseña (opcional)" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} style={{marginRight:8}} />
                      <button onClick={() => guardarEdicion(u.id)}>Guardar</button>
                      <button onClick={cancelarEdicion} style={{marginLeft:8}}>Cancelar</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => iniciarEdicion(u)}>Editar</button>
                      <button onClick={() => eliminarUsuario(u.id)} style={{marginLeft:8, color:'red'}}>Eliminar</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {mensaje && <div style={{color:'green', marginTop:16}}>{mensaje}</div>}
      {error && <div style={{color:'red', marginTop:16}}>{error}</div>}
    </div>
  );
}

export default GestionUsuarios; 
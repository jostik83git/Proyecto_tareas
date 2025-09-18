import React, { useState, useEffect } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

function Registro() {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rol_id, setRolId] = useState('');
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/api/roles')
      .then(res => setRoles(res.data))
      .catch(() => setRoles([]));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!nombre || !email || !password || !rol_id) {
      setError('Todos los campos son obligatorios');
      return;
    }
    try {
      await api.post('/api/registro', { nombre, email, password, rol_id });
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.error || 'Error al registrar usuario');
    }
  };

  return (
  <div style={{
    maxWidth: 420,
    margin: '48px auto',
    padding: 32,
    background: '#f5fafd',
    borderRadius: 16,
    border: '1.5px solid #b3c6e0',
    boxShadow: '0 4px 16px rgba(44, 62, 80, 0.08)'
  }}>
    <h2 style={{textAlign: 'center', color: '#1976d2', marginBottom: 28}}>Registro de usuario</h2>
    <form onSubmit={handleSubmit} style={{display: 'flex', flexDirection: 'column', gap: 18}}>
      <input type="text" placeholder="Nombre" value={nombre} onChange={e => setNombre(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}} />
      <input type="email" placeholder="Correo" value={email} onChange={e => setEmail(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}} />
      <input type="password" placeholder="Contraseña" value={password} onChange={e => setPassword(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}} />
      <select value={rol_id} onChange={e => setRolId(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}}>
        <option value="">Selecciona un rol</option>
        {roles.map(rol => (
          <option key={rol.id} value={rol.id}>{rol.nombre}</option>
        ))}
      </select>
      <button type="submit" style={{padding: '12px 0', borderRadius: 8, background: '#1976d2', color: '#fff', fontWeight: 'bold', fontSize: 17, border: 'none', marginTop: 8, cursor: 'pointer', boxShadow: '0 2px 8px rgba(25, 118, 210, 0.08)'}}>Registrar</button>
    </form>
    {error && <p style={{color: 'red', marginTop: 16, textAlign: 'center'}}>{error}</p>}
    <button onClick={() => navigate(-1)} style={{marginTop: 24, padding: '10px 0', width: '100%', borderRadius: 8, background: '#e3f2fd', color: '#1976d2', fontWeight: 'bold', fontSize: 16, border: 'none', cursor: 'pointer', boxShadow: '0 1px 4px rgba(25, 118, 210, 0.06)'}}>Regresar</button>
  </div>
)}
export default Registro; 
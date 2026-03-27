import React, { useState, useEffect } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

function NuevaTarea() {
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [maquinaEquipo, setMaquinaEquipo] = useState('');
  const [areasSeleccionadas, setAreasSeleccionadas] = useState([]);
  const [error, setError] = useState('');
  const [fechaEntrega, setFechaEntrega] = useState('');
  const navigate = useNavigate();
  const usuario = JSON.parse(localStorage.getItem('usuario'));

  const handleAreaChange = (id) => {
    setAreasSeleccionadas(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!titulo || areasSeleccionadas.length === 0) {
      setError('El título y al menos un área responsable son obligatorios');
      return;
    }
    try {
      await api.post('/api/tareas', {
        titulo,
        descripcion,
          maquina_equipo: maquinaEquipo,
        usuario_id: usuario.id,
        estado: 'Pendiente',
        areas_responsables: areasSeleccionadas,
        fecha_entrega: fechaEntrega || null
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Error al crear la tarea');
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
    <h2 style={{textAlign: 'center', color: '#1976d2', marginBottom: 28}}>Nueva Tarea</h2>
    
    <form onSubmit={handleSubmit} style={{display: 'flex', flexDirection: 'column', gap: 18}}>
      <input type="text" placeholder="Título" value={titulo} onChange={e => setTitulo(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}} />
      <textarea placeholder="Descripción" value={descripcion} onChange={e => setDescripcion(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none', minHeight: 60}} />
  <input type="text" placeholder="Máquina / Equipo (opcional)" value={maquinaEquipo} onChange={e => setMaquinaEquipo(e.target.value)} style={{padding: 12, borderRadius: 8, border: '1px solid #b3c6e0', fontSize: 16, outline: 'none'}} />
      <div style={{marginBottom: 8}}>
        <b>Áreas responsables:</b><br />
        {AREAS.map(area => (
          <label key={area.id} style={{marginRight: 12, fontSize: 15}}>
            <input
              type="checkbox"
              checked={areasSeleccionadas.includes(area.id)}
              onChange={() => handleAreaChange(area.id)}
              style={{marginRight: 4}}
            />
            {area.nombre}
          </label>
        ))}
      </div>
      <div>
        <b>Fecha de entrega (opcional):</b><br />
        <input type="date" value={fechaEntrega} onChange={e => setFechaEntrega(e.target.value)} style={{padding: 8, borderRadius: 6, border: '1px solid #b3c6e0', fontSize: 15, outline: 'none'}} />
      </div>
      <button type="submit" style={{padding: '12px 0', borderRadius: 8, background: '#1976d2', color: '#fff', fontWeight: 'bold', fontSize: 17, border: 'none', marginTop: 8, cursor: 'pointer', boxShadow: '0 2px 8px rgba(25, 118, 210, 0.08)'}}>Crear</button>
    </form>
    {error && <p style={{color: 'red', marginTop: 16, textAlign: 'center'}}>{error}</p>}
    <button onClick={() => navigate(-1)} style={{marginTop: 24, padding: '10px 0', width: '100%', borderRadius: 8, background: '#e3f2fd', color: '#1976d2', fontWeight: 'bold', fontSize: 16, border: 'none', cursor: 'pointer', boxShadow: '0 1px 4px rgba(25, 118, 210, 0.06)'}}>Regresar</button>
  </div>
);
}

export default NuevaTarea; 
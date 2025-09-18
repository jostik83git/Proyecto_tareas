import React, { useEffect, useState } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

function EditarInformacionImportante() {
  const usuario = JSON.parse(localStorage.getItem('usuario'));
  const rolesPermitidos = [1, 3, 6];
  const puedeEditar = usuario && rolesPermitidos.includes(Number(usuario.rol_id));
  const [mensaje, setMensaje] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/informacion-importante')
      .then(res => setMensaje(res.data.mensaje))
      .catch(() => setMensaje(''))
      .finally(() => setCargando(false));
  }, []);

  const guardarMensaje = async () => {
    setError('');
    setGuardado(false);
    try {
      await api.put('/api/informacion-importante', { mensaje }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      setGuardado(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar la información importante');
    }
  };

  if (!puedeEditar) return <div style={{padding: 24}}>No tienes permiso para editar la información importante.</div>;

  return (
    <div style={{maxWidth: 600, margin: '40px auto', padding: 24, background: '#f8f8f8', borderRadius: 8, border: '1px solid #ddd'}}>
      <h2>Editar información importante</h2>
      {cargando ? <div>Cargando...</div> : (
        <>
          <textarea value={mensaje} onChange={e => setMensaje(e.target.value)} style={{width: '100%', minHeight: 80}} />
          <div style={{marginTop: 12}}>
            <button onClick={guardarMensaje}>Guardar</button>
            <button onClick={() => navigate('/')} style={{marginLeft: 8}}>Volver</button>
          </div>
          {guardado && <div style={{color:'green', marginTop:8}}>Información guardada correctamente.</div>}
          {error && <div style={{color:'red', marginTop:8}}>{error}</div>}
        </>
      )}
    </div>
  );
}

export default EditarInformacionImportante; 
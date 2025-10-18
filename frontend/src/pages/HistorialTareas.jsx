import React, { useEffect, useState } from 'react';
import api from '../api';
import * as XLSX from 'xlsx';
import { useNavigate } from 'react-router-dom';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

function HistorialTareas() {
  const [tareas, setTareas] = useState([]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
  const [expanded, setExpanded] = useState({}); // { tareaId: true/false }
  const navigate = useNavigate();
  const usuario = JSON.parse(localStorage.getItem('usuario'));

  useEffect(() => {
    api.get(`/api/tareas/${usuario.id}`)
      .then(res => setTareas(res.data))
      .catch(() => setTareas([]));
  }, []);

  const toggleHistorial = async (tareaId) => {
    setExpanded(prev => ({ ...prev, [tareaId]: !prev[tareaId] }));
    if (!historiales[tareaId]) {
      const res = await api.get(`/api/tareas/${tareaId}/historial`);
      setHistoriales(prev => ({ ...prev, [tareaId]: res.data }));
    }
  };

  const descargarExcel = () => {
    // Unimos todos los historiales en un solo array
    let data = [];
    tareas.forEach(t => {
      const hist = historiales[t.id] || [];
      if (hist.length === 0) {
        data.push({
          Tarea: t.titulo,
          Estado: t.estado,
          'Área actual': AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id,
          Fecha: '',
          Usuario: '',
          Área: '',
          Observación: ''
        });
      } else {
        hist.forEach(h => {
          data.push({
            Tarea: t.titulo,
            Estado: h.estado,
            'Área actual': AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id,
            Fecha: h.fecha,
            Usuario: h.usuario,
            Área: h.area,
            Observación: h.comentario
          });
        });
      }
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Historial');
    XLSX.writeFile(wb, 'historial_tareas.xlsx');
  };

  return (
    <div style={{padding: 24}}>
      <h1 style={{textAlign: 'center'}}>Historial de Tareas</h1>
      <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 16}}>
        <button onClick={() => navigate(-1)}>Regresar</button>
        <button onClick={descargarExcel}>Descargar Excel</button>
      </div>
      <table style={{width: '100%', borderCollapse: 'collapse', marginTop: 20}}>
        <thead>
          <tr>
            <th style={{textAlign: 'left', padding: 8}}>Creación</th>
            <th style={{textAlign: 'left', padding: 8}}>Título</th>
            <th style={{textAlign: 'left', padding: 8}}>Estado</th>
            <th style={{textAlign: 'left', padding: 8}}>Área actual</th>
            <th style={{textAlign: 'left', padding: 8}}>Ver historial</th>
          </tr>
        </thead>
        <tbody>
          {tareas.length === 0 && (
            <tr><td colSpan={5}>No hay tareas registradas.</td></tr>
          )}
          {tareas.map(t => (
            <React.Fragment key={t.id}>
              <tr style={{borderBottom: '1px solid #eee'}}>
                <td style={{padding: 8}}>{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                <td style={{padding: 8}}>{t.titulo}</td>
                <td style={{padding: 8}}>{t.estado}</td>
                <td style={{padding: 8}}>{AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id}</td>
                <td style={{padding: 8}}>
                  <button onClick={() => toggleHistorial(t.id)}>
                    {expanded[t.id] ? 'Ocultar' : 'Ver'} historial
                  </button>
                </td>
              </tr>
              {expanded[t.id] && (
                <tr>
                  <td colSpan={5} style={{background: '#fafafa', padding: 8}}>
                    <b>Historial:</b>
                    <ul>
                      {(historiales[t.id] || []).length === 0 && <li>No hay observaciones.</li>}
                      {(historiales[t.id] || []).map(h => (
                        <li key={h.id}>
                          <b>{new Date(h.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} - {h.usuario} ({h.area}):</b> {h.estado} <br />
                          {h.comentario}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default HistorialTareas; 
import React, { useEffect, useState } from 'react';
import api from '../api';
import '../styles/tables.css';
import * as XLSX from 'xlsx';
import { useNavigate } from 'react-router-dom';

const AREAS = [
  { id: 1, nombre: 'Operación' },
  { id: 2, nombre: 'Almacén' },
  { id: 3, nombre: 'Comercial' },
  { id: 4, nombre: 'Contabilidad' },
  { id: 5, nombre: 'Administración' },
];

// Helpers for fuzzy matching company names
const normalizeString = (s) => {
  if (!s && s !== '') return '';
  try {
    return String(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\w\s-]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  } catch (e) {
    return String(s || '').toLowerCase().trim();
  }
};

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

const similarEnough = (a, b, threshold = 0.8) => {
  const na = normalizeString(a || '');
  const nb = normalizeString(b || '');
  if (!na && !nb) return true;
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return false;
  const sim = 1 - dist / maxLen;
  return sim >= threshold;
};

function HistorialTareas() {
  const [tareas, setTareas] = useState([]);
  const [historiales, setHistoriales] = useState({}); // { tareaId: [historial] }
  const [expanded, setExpanded] = useState({}); // { tareaId: true/false }
  const navigate = useNavigate();
  const usuario = JSON.parse(localStorage.getItem('usuario'));
  const [companyFilter, setCompanyFilter] = useState('');

  useEffect(() => {
    // Obtener todas las tareas (incluyendo archivadas) para que todos los usuarios vean todo el historial
    api.get(`/api/tareas/0?include_archived=1`)
      .then(res => setTareas(res.data || []))
      .catch(() => setTareas([]));
  }, []);

  // Derived list of companies for filter (use normalized keys to dedupe)
  const companiesMap = {};
  tareas.forEach(t => {
    const raw = (t.empresa || t.titulo || '').toString().trim();
    const key = normalizeString(raw);
    if (raw && !companiesMap[key]) companiesMap[key] = raw;
  });
  const companies = Object.values(companiesMap);

  const visibleTasks = tareas.filter(t => {
    if (!companyFilter) return true;
    const name = (t.empresa || t.titulo || '').toString();
    return similarEnough(name, companyFilter, 0.8);
  });

  const toggleHistorial = async (tareaId) => {
    setExpanded(prev => ({ ...prev, [tareaId]: !prev[tareaId] }));
    if (!historiales[tareaId]) {
      const res = await api.get(`/api/tareas/${tareaId}/historial`);
      setHistoriales(prev => ({ ...prev, [tareaId]: res.data }));
    }
  };

  const unarchiveTask = async (tareaId) => {
    if (!usuario) return alert('Necesitas iniciar sesión con permisos para desarchivar');
    const allowed = [1,3,6];
    if (!allowed.includes(usuario.rol_id)) return alert('No tienes permisos para desarchivar esta tarea');
    if (!window.confirm('¿Confirmas desarchivar la tarea?')) return;
    try {
      const token = localStorage.getItem('token');
      await api.put(`/api/tareas/${tareaId}/unarchive`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setTareas(prev => prev.map(t => t.id === tareaId ? { ...t, archived: 0 } : t));
      // refresh historial panel if open
      setExpanded(prev => ({ ...prev, [tareaId]: prev[tareaId] }));
      alert('Tarea desarchivada correctamente');
    } catch (err) {
      console.error('Unarchive error', err);
      alert(err.response?.data?.error || 'Error al desarchivar la tarea');
    }
  };

  const descargarExcel = async () => {
    // Asegurarnos de tener los historiales de todas las tareas visibles antes de generar el excel
    const pendientes = visibleTasks.filter(t => !historiales[t.id]);
    let allHist = { ...historiales };
    if (pendientes.length > 0) {
      try {
        const promises = pendientes.map(t => api.get(`/api/tareas/${t.id}/historial`).then(r => ({ id: t.id, data: r.data })).catch(() => ({ id: t.id, data: [] })));
        const results = await Promise.all(promises);
        results.forEach(r => { allHist[r.id] = r.data; });
        setHistoriales(allHist);
      } catch (e) {
        // continuar aunque falle alguna petición
      }
    }

    // Unimos todos los historiales en un solo array, incluyendo metadata de la tarea
    let data = [];
    visibleTasks.forEach(t => {
      const hist = (allHist[t.id] || []).length ? allHist[t.id] : [];
      if (!hist || hist.length === 0) {
        data.push({
          'Creación': t.fecha_creacion || '',
          'Tarea': t.titulo,
          'Archivada': t.archived ? 'Sí' : 'No',
          'Máquina/Equipo': t.maquina || t.equipo || t.maquina_equipo || t.equipo_maquina || t.device || t.maquinaEquipo || '',
          'Descripción': t.descripcion || t.detalle || '',
          'Estado actual': t.estado || '',
          'Área actual': AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id || '',
          'Fecha historial': '',
          'Usuario historial': '',
          'Área historial': '',
          'Observación': ''
        });
      } else {
        hist.forEach(h => {
          data.push({
            'Creación': t.fecha_creacion || '',
            'Tarea': t.titulo,
            'Archivada': t.archived ? 'Sí' : 'No',
            'Máquina/Equipo': t.maquina || t.equipo || t.maquina_equipo || t.equipo_maquina || t.device || t.maquinaEquipo || '',
            'Descripción': t.descripcion || t.detalle || '',
            'Estado actual': t.estado || '',
            'Área actual': AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id || '',
            'Fecha historial': h.fecha || '',
            'Usuario historial': h.usuario || '',
            'Área historial': h.area || '',
            'Observación': h.comentario || ''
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
        <div style={{display:'flex', gap:8, alignItems:'center'}}>
          <label style={{fontWeight:600}}>Filtrar por empresa:</label>
          <select value={companyFilter} onChange={e => setCompanyFilter(e.target.value)}>
            <option value="">Todas</option>
            {companies.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={descargarExcel}>Descargar Excel</button>
        </div>
      </div>
      <table className="shared-table">
        <thead>
          <tr>
            <th className="shared-th" style={{width: '12%'}}>Creación</th>
            <th className="shared-th" style={{width: '30%'}}>Título</th>
            <th className="shared-th" style={{width: '14%'}}>Máquina / Equipo</th>
            <th className="shared-th" style={{width: '20%'}}>Descripción</th>
            <th className="shared-th" style={{width: '10%'}}>Estado</th>
            <th className="shared-th" style={{width: '14%'}}>Área actual</th>
            <th className="shared-th" style={{width: '10%'}}>Ver historial</th>
          </tr>
        </thead>
        <tbody>
          {visibleTasks.length === 0 && (
            <tr><td colSpan={5}>No hay tareas registradas.</td></tr>
          )}
          {visibleTasks.map(t => (
            <React.Fragment key={t.id}>
              <tr className="table-row">
                <td className="shared-td">{t.fecha_creacion ? new Date(t.fecha_creacion).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : ''}</td>
                <td className="shared-td">
                  <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                    <span>{t.titulo}</span>
                    {t.archived ? (
                      <>
                      <span style={{background: '#f8d7da', color: '#721c24', padding: '2px 6px', borderRadius: 6, fontSize: 12, border: '1px solid #f5c6cb'}}>Archivada</span>
                      {usuario && [1,3,6].includes(usuario.rol_id) && (
                        <button onClick={() => unarchiveTask(t.id)} style={{marginLeft: 6, background: '#28a745', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: 6}}>Desarchivar</button>
                      )}
                      </>
                    ) : null}
                  </div>
                </td>
                <td className="shared-td">{t.maquina || t.equipo || t.maquina_equipo || t.equipo_maquina || t.device || t.maquinaEquipo || <span style={{color:'#888'}}>No aplica</span>}</td>
                <td className="shared-td" style={{maxWidth: 320, whiteSpace: 'pre-line', overflowWrap: 'break-word'}}>{t.descripcion || t.detalle || <span style={{color:'#888'}}>Sin descripción</span>}</td>
                <td className="shared-td">{t.estado}</td>
                <td className="shared-td">{AREAS.find(a => a.id === t.area_actual_id)?.nombre || t.area_actual_id}</td>
                <td className="shared-td">
                  <button onClick={() => toggleHistorial(t.id)}>
                    {expanded[t.id] ? 'Ocultar' : 'Ver'} historial
                  </button>
                </td>
              </tr>
              {expanded[t.id] && (
                <tr>
                  <td colSpan={5} style={{background: '#fafafa', padding: 12}}>
                    {t.archived && (
                      <div style={{background: '#fff3cd', color: '#856404', padding: 8, borderRadius: 6, marginBottom: 8, border: '1px solid #ffeeba'}}>Esta tarea está archivada. Aparece aquí solo para referencia histórica.</div>
                    )}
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
import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import TareaDetalle from './pages/TareaDetalle.jsx';
import NuevaTarea from './pages/NuevaTarea.jsx';
import Registro from './pages/Registro.jsx';
import SeguimientoPublico from './pages/SeguimientoPublico.jsx';
import HistorialTareas from './pages/HistorialTareas.jsx';
import RutaPrivada from './components/RutaPrivada.jsx';
import EditarMensaje from './pages/EditarMensaje.jsx';
import EditarInformacionImportante from './pages/EditarInformacionImportante.jsx';
import GestionUsuarios from './pages/GestionUsuarios.jsx';
import logoAirecomed from './assets/logo_airecomed.jpg';

function App() {
  const [now, setNow] = React.useState(new Date());
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div style={{minHeight: '100vh', background: '#f9f9f9'}}>
      <div style={{display: 'flex', alignItems: 'center', padding: '10px 24px 0 24px', background: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', position: 'sticky', top: 0, zIndex: 100, minHeight: 56}}>
        <img src={logoAirecomed} alt="Logo AireComed" style={{height: 48, marginRight: 24, flexShrink: 0}} />
        <div style={{flex: 1}}></div>
        <div style={{fontSize: 18, color: '#1976d2', fontWeight: 500, minWidth: 220, textAlign: 'right'}}>
          {now.toLocaleString('es-CO', { dateStyle: 'full', timeStyle: 'medium' })}
        </div>
      </div>
      <div style={{padding: '0 24px 24px 24px'}}>
        <Router>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/tarea/:id" element={<TareaDetalle />} />
            <Route path="/nueva" element={<NuevaTarea />} />
            <Route path="/registro" element={<Registro />} />
            <Route path="/seguimiento" element={<SeguimientoPublico />} />
            <Route path="/historial" element={<RutaPrivada><HistorialTareas /></RutaPrivada>} />
            <Route path="/editar-mensaje" element={<RutaPrivada><EditarMensaje /></RutaPrivada>} />
            <Route path="/editar-informacion-importante" element={<RutaPrivada><EditarInformacionImportante /></RutaPrivada>} />
            <Route path="/usuarios" element={<RutaPrivada><GestionUsuarios /></RutaPrivada>} />
          </Routes>
        </Router>
      </div>
    </div>
  );
}

export default App; 
import RutaPrivada from './components/RutaPrivada';
import SeguimientoPublico from './pages/SeguimientoPublico';

<Routes>
  <Route path="/login" element={<Login />} />
  <Route path="/registro" element={<Registro />} />
  <Route path="/" element={<RutaPrivada><Home /></RutaPrivada>} />
  <Route path="/nueva" element={<RutaPrivada><NuevaTarea /></RutaPrivada>} />
  <Route path="/tarea/:id" element={<RutaPrivada><TareaDetalle /></RutaPrivada>} />
  <Route path="/seguimiento" element={<SeguimientoPublico />} />
</Routes> 
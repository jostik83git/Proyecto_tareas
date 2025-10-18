import React, { useState } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/api/login', { email, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('usuario', JSON.stringify(res.data.user || res.data.usuario));
      navigate('/');
      window.location.reload();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al iniciar sesión');
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <img src="/assets/logo.png" alt="AireComed" className="login-logo" onError={(e)=>{e.target.style.display='none'}} />
          <h2>Iniciar sesión</h2>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="input-label">
            Correo
            <input
              type="email"
              className="input-field"
              placeholder="tu@empresa.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="input-label">
            Contraseña
            <input
              type="password"
              className="input-field"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </label>

          <button className="btn primary" type="submit">Entrar</button>
          {error && <p className="login-error">{error}</p>}
        </form>

        <div className="login-footer">
          <small>¿No tienes cuenta? <a href="/registro">Regístrate</a></small>
        </div>
      </div>
    </div>
  );
}

export default Login;
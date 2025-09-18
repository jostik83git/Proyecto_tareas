import React from 'react';
import { useNavigate } from 'react-router-dom';

function LogoutButton() {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    navigate('/login');
  };

  return (
    <button onClick={handleLogout} style={{marginLeft: 10}}>
      Cerrar sesión
    </button>
  );
}

export default LogoutButton; 
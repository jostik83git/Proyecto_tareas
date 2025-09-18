import axios from 'axios';

const api = axios.create({
  baseURL: 'http://192.168.1.86:3001', // Cambia el puerto si tu backend usa otro
});

export default api; 
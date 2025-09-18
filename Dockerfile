# Usa una imagen oficial de Node.js
FROM node:18

# Crea el directorio de la app
WORKDIR /app

# Copia los archivos del backend y frontend
COPY backend ./backend
COPY frontend ./frontend

# Instala dependencias del backend
WORKDIR /app/backend
RUN npm install

# Construye el frontend
WORKDIR /app/frontend
RUN npm install && npm run build

# Copia el build del frontend al backend/public
RUN rm -rf /app/backend/public/* && cp -r dist/* /app/backend/public/

# Vuelve al backend y expone el puerto
WORKDIR /app/backend
EXPOSE 3001

# Comando para iniciar el backend
CMD ["npm", "start"]

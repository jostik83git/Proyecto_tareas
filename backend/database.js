const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('./database.sqlite');

db.serialize(() => {
  // Tabla de roles
  db.run(`CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE
  )`);

  // Tabla de áreas
  db.run(`CREATE TABLE IF NOT EXISTS areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE
  )`);

  // Tabla de usuarios
  db.run(`CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    rol_id INTEGER,
    FOREIGN KEY (rol_id) REFERENCES roles(id)
  )`);

  // Tabla de tareas
  db.run(`CREATE TABLE IF NOT EXISTS tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo TEXT NOT NULL,
    descripcion TEXT,
    estado TEXT NOT NULL,
    area_actual_id INTEGER,
    maquina_equipo TEXT,
    usuario_creador_id INTEGER,
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    areas_responsables TEXT,
    FOREIGN KEY (area_actual_id) REFERENCES areas(id),
    FOREIGN KEY (usuario_creador_id) REFERENCES usuarios(id)
  )`);

  // Tabla de historial de tareas (observaciones y cambios)
  db.run(`CREATE TABLE IF NOT EXISTS historial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tarea_id INTEGER,
    area_id INTEGER,
    usuario_id INTEGER,
    comentario TEXT,
    estado TEXT,
    fecha DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tarea_id) REFERENCES tareas(id),
    FOREIGN KEY (area_id) REFERENCES areas(id),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
  )`);

  // Tabla de información importante
  db.run(`CREATE TABLE IF NOT EXISTS informacion_importante (
    id INTEGER PRIMARY KEY,
    mensaje TEXT,
    fecha_actualizacion DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  // Insertar registro inicial si no existe
  db.get('SELECT COUNT(*) as count FROM informacion_importante WHERE id = 1', [], (err, row) => {
    if (!err && row.count === 0) {
      db.run('INSERT INTO informacion_importante (id, mensaje) VALUES (1, "cumpleaños en la semana")');
    }
  });

  // Insertar roles por defecto
  const roles = [
    'Director Operativo',
    'Coordinador Operativo',
    'Director Comercial',
    'Coordinador Comercial',
    'Auxiliar Comercial/Almacén',
    'Gerencia',
    'Contabilidad'
  ];
  roles.forEach(rol => {
    db.run('INSERT OR IGNORE INTO roles (nombre) VALUES (?)', [rol]);
  });

  // Insertar áreas por defecto
  const areas = [
    'Operación',
    'Almacén',
    'Comercial',
    'Contabilidad',
    'Administración'
  ];
  areas.forEach(area => {
    db.run('INSERT OR IGNORE INTO areas (nombre) VALUES (?)', [area]);
  });

  // Modificación de la tabla tareas para agregar areas_responsables
  // Si la tabla ya existe, solo se agrega la columna si no existe
  const addAreasResponsables = `ALTER TABLE tareas ADD COLUMN areas_responsables TEXT`;
  db.run(addAreasResponsables, [], (err) => {
    // Si la columna ya existe, ignorar el error
  });

  

  console.log('Tablas y datos iniciales creados correctamente.');
});

db.close(); 
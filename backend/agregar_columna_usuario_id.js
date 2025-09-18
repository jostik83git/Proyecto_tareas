// Script para agregar la columna usuario_id a la tabla tareas si no existe
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('./database.sqlite', (err) => {
  if (err) {
    console.error('Error al abrir la base de datos:', err.message);
    process.exit(1);
  }
});

db.all("PRAGMA table_info(tareas)", (err, columns) => {
  if (err) {
    console.error('Error al obtener información de la tabla tareas:', err.message);
    db.close();
    process.exit(1);
  }
  const existe = columns.some(col => col.name === 'usuario_id');
  if (existe) {
    console.log('La columna usuario_id ya existe en la tabla tareas.');
    db.close();
    process.exit(0);
  }
  db.run('ALTER TABLE tareas ADD COLUMN usuario_id INTEGER', (err) => {
    if (err) {
      console.error('Error al agregar la columna usuario_id:', err.message);
    } else {
      console.log('Columna usuario_id agregada correctamente a la tabla tareas.');
    }
    db.close();
  });
}); 
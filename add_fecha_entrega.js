const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./backend/database.sqlite');
db.run('ALTER TABLE tareas ADD COLUMN fecha_entrega TEXT', (err) => {
  if (err) {
    if (err.message.includes('duplicate column name')) {
      console.log('La columna ya existe');
    } else {
      console.error(err);
    }
  } else {
    console.log('Columna agregada');
  }
  db.close();
}); 
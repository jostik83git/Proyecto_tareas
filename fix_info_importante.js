const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./backend/database.sqlite');
db.get('SELECT * FROM informacion_importante WHERE id = 1', (err, row) => {
  if (!row) {
    db.run('INSERT INTO informacion_importante (id, mensaje) VALUES (?, ?)', [1, 'cumpleaños en la semana'], (e) => {
      if (e) {
        console.error('Error al insertar:', e);
        process.exit(1);
      } else {
        console.log('Registro insertado');
        process.exit(0);
      }
    });
  } else {
    console.log('Registro ya existe');
    process.exit(0);
  }
}); 
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, '..', 'database.sqlite');
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    process.exit(1);
  }
});

const email = process.argv[2];
if (!email) {
  console.error('Uso: node query_db.cjs <email>');
  process.exit(1);
}

console.log('Base de datos:', dbPath);
console.log('Buscando usuario con email:', email);

db.get('SELECT * FROM usuarios WHERE lower(email) = lower(?)', [email], (err, user) => {
  if (err) {
    console.error('Error al consultar usuarios:', err.message);
    db.close();
    return;
  }
  if (!user) {
    console.log('Usuario no encontrado en tabla usuarios.');
    // Aun así, intentar buscar historial que contenga el email en campos texto
    console.log('\nBuscando entradas de historial que contengan el email en texto...');
    db.all(`SELECT h.*, t.titulo as tarea_titulo, a.nombre as area_nombre, u.email as usuario_email, u.nombre as usuario_nombre
            FROM historial h
            LEFT JOIN tareas t ON t.id = h.tarea_id
            LEFT JOIN areas a ON a.id = h.area_id
            LEFT JOIN usuarios u ON u.id = h.usuario_id
            WHERE h.comentario LIKE '%' || ? || '%' OR h.estado LIKE '%' || ? || '%' OR h.fecha LIKE '%' || ? || '%' 
            ORDER BY h.fecha DESC LIMIT 100`, [email, email, email], (err2, rows2) => {
      if (err2) console.error('Error buscando historial:', err2.message);
      else console.table(rows2 || []);
      db.close();
    });
    return;
  }

  console.log('\nUsuario encontrado:');
  console.table([user]);

  // Consultar historial asociado por usuario_id
  db.all(`SELECT h.*, t.titulo as tarea_titulo, a.nombre as area_nombre, u.email as usuario_email, u.nombre as usuario_nombre
          FROM historial h
          LEFT JOIN tareas t ON t.id = h.tarea_id
          LEFT JOIN areas a ON a.id = h.area_id
          LEFT JOIN usuarios u ON u.id = h.usuario_id
          WHERE h.usuario_id = ?
          ORDER BY h.fecha DESC LIMIT 200`, [user.id], (err3, rows) => {
    if (err3) {
      console.error('Error al consultar historial por usuario_id:', err3.message);
      db.close();
      return;
    }
    console.log(`\nEntradas en historial asociadas al usuario id=${user.id}: (${rows.length})`);
    if (rows.length) console.table(rows);

    // Además, listar los historial de tareas donde el campo area_id corresponde a alguna área para ver asignaciones
    db.all(`SELECT h.*, t.titulo as tarea_titulo, a.nombre as area_nombre
            FROM historial h
            LEFT JOIN tareas t ON t.id = h.tarea_id
            LEFT JOIN areas a ON a.id = h.area_id
            WHERE h.tarea_id IN (SELECT tarea_id FROM historial WHERE usuario_id = ?)
            ORDER BY h.fecha DESC LIMIT 200`, [user.id], (err4, rows4) => {
      if (err4) console.error('Error consultando historial relacionado:', err4.message);
      else {
        console.log('\nHistorial de tareas relacionadas (últimas 200):');
        if (rows4.length) console.table(rows4);
      }
      db.close();
    });
  });
});

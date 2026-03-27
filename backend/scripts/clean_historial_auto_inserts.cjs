const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

// Usage: node clean_historial_auto_inserts.cjs [--yes]
// This script will:
// 1) Create a binary backup copy of the database (database.sqlite.YYYYMMDD_HHMMSS.bak)
// 2) Find historial rows that very likely were auto-inserted at task creation
//    Criteria: (comentario IS NULL OR comentario = '') AND estado = 'Pendiente' AND the historial.fecha equals the tarea.fecha_creacion
// 3) Print the candidates and, if run with --yes, delete them.

const repoRoot = path.resolve(__dirname, '..');
const dbPath = path.resolve(repoRoot, 'database.sqlite');

if (!fs.existsSync(dbPath)) {
  console.error('No se encontró la base de datos en', dbPath);
  process.exit(1);
}

// Create backup
const now = new Date();
const stamp = now.toISOString().replace(/[:.]/g, '-');
const backupPath = dbPath + '.' + stamp + '.bak';
try {
  fs.copyFileSync(dbPath, backupPath);
  console.log('Copia de seguridad creada en:', backupPath);
} catch (err) {
  console.error('Error creando copia de seguridad:', err.message);
  process.exit(1);
}

const db = new sqlite3.Database(dbPath);

const sql = `
SELECT h.id, h.tarea_id, h.usuario_id, h.comentario, h.estado, h.fecha, t.fecha_creacion
FROM historial h
JOIN tareas t ON t.id = h.tarea_id
WHERE (h.comentario IS NULL OR TRIM(h.comentario) = '')
  AND h.estado = 'Pendiente'
  AND t.fecha_creacion = h.fecha
ORDER BY h.fecha ASC
`;

console.log('Buscando posibles inserciones automáticas (criterio: comentario vacío, estado Pendiente y fecha igual a fecha_creacion de la tarea)...');

db.all(sql, [], (err, rows) => {
  if (err) {
    console.error('Error consultando la base de datos:', err.message);
    db.close();
    process.exit(1);
  }

  if (!rows || rows.length === 0) {
    console.log('No se encontraron entradas que cumplan el criterio. Nada para borrar.');
    db.close();
    process.exit(0);
  }

  console.log(`Encontradas ${rows.length} entradas candidatas a borrar:`);
  rows.forEach(r => {
    console.log(`- id=${r.id}, tarea_id=${r.tarea_id}, usuario_id=${r.usuario_id || 'NULL'}, fecha=${r.fecha}, comentario='${r.comentario || ''}', estado=${r.estado}`);
  });

  const doDelete = process.argv.includes('--yes');
  if (!doDelete) {
    console.log('\nNo se borrará nada por seguridad. Para eliminar las filas ejecuta este script con el flag --yes:\n');
    console.log('node clean_historial_auto_inserts.cjs --yes');
    db.close();
    process.exit(0);
  }

  const ids = rows.map(r => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const delSql = `DELETE FROM historial WHERE id IN (${placeholders})`;
  db.run(delSql, ids, function(err2) {
    if (err2) {
      console.error('Error al eliminar filas:', err2.message);
      db.close();
      process.exit(1);
    }
    console.log(`Eliminadas ${this.changes} filas del historial.`);
    db.close();
    process.exit(0);
  });
});

const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./backend/database.sqlite');
db.all("PRAGMA table_info(tareas)", (err, rows) => {
  if (err) throw err;
  console.log(rows.map(r => r.name));
  db.close();
}); 
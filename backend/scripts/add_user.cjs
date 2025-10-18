const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = path.resolve(__dirname, '..', 'database.sqlite');
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    process.exit(1);
  }
});

const email = process.argv[2] || 'coordinadora.comercial@airecomed.com';
const nombre = process.argv[3] || 'Coordinadora Comercial';
const password = process.argv[4] || 'TempPass123!';
const rol_id = Number(process.argv[5] || 4);

(async () => {
  try {
    const hashed = await bcrypt.hash(password, 10);
    db.get('SELECT * FROM usuarios WHERE lower(email) = lower(?)', [email], (err, row) => {
      if (err) {
        console.error('Error querying usuarios:', err.message);
        db.close();
        return;
      }
      if (row) {
        // actualizar
        db.run('UPDATE usuarios SET nombre = ?, password = ?, rol_id = ? WHERE id = ?', [nombre, hashed, rol_id, row.id], function(err2) {
          if (err2) console.error('Error updating user:', err2.message);
          else console.log('Usuario actualizado:', email);
          db.close();
        });
      } else {
        db.run('INSERT INTO usuarios (nombre, email, password, rol_id) VALUES (?, ?, ?, ?)', [nombre, email, hashed, rol_id], function(err3) {
          if (err3) console.error('Error inserting user:', err3.message);
          else console.log('Usuario creado:', email, 'id=', this.lastID);
          db.close();
        });
      }
    });
  } catch (e) {
    console.error('Error hashing password:', e.message);
    db.close();
  }
})();

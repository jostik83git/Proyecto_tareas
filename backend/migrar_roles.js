// Script para migrar los valores de 'rol' a 'rol_id' en la tabla usuarios
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('./database.sqlite', (err) => {
  if (err) {
    console.error('Error al abrir la base de datos:', err.message);
    process.exit(1);
  }
});

// Copiar 'rol' a 'rol_id' donde 'rol_id' sea NULL
const migrar = () => {
  db.run("UPDATE usuarios SET rol_id = rol WHERE rol_id IS NULL", [], function(err) {
    if (err) {
      console.error('Error al migrar roles:', err.message);
      db.close();
      process.exit(1);
    }
    // Asegurar que los roles 1, 3 y 6 tengan el valor correcto en rol_id
    db.run("UPDATE usuarios SET rol_id = 1 WHERE rol = 1", [], function(err) {
      if (err) console.error('Error actualizando Director Operativo:', err.message);
      db.run("UPDATE usuarios SET rol_id = 3 WHERE rol = 3", [], function(err) {
        if (err) console.error('Error actualizando Director Comercial:', err.message);
        db.run("UPDATE usuarios SET rol_id = 6 WHERE rol = 6", [], function(err) {
          if (err) console.error('Error actualizando Gerencia:', err.message);
          console.log('Migración de roles completada.');
          db.close();
        });
      });
    });
  });
};

migrar(); 
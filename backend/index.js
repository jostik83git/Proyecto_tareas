// Importaciones de módulos
import express from 'express';
import cors from 'cors';
import sqlite3Base from 'sqlite3';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// --- Configuración Inicial ---
const sqlite3 = sqlite3Base.verbose();
const app = express();
const PORT = process.env.PORT || 3001;

// Servir archivos estáticos del frontend compilado
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// Para cualquier ruta que no sea API, devolver el index.html del frontend
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

// --- Middlewares ---
app.use(cors());
app.use(express.json());

// --- Conexión a la Base de Datos ---
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) {
        console.error('Error al abrir la base de datos', err.message);
    } else {
        console.log('Conectado a la base de datos SQLite.');
        // Migraciones automáticas
        db.run(`CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            rol_id INTEGER NOT NULL DEFAULT 2
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS tareas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titulo TEXT NOT NULL,
            descripcion TEXT,
            completada INTEGER DEFAULT 0,
            usuario_id INTEGER,
            fecha_entrega TEXT,
            FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS informacion_importante (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            mensaje TEXT NOT NULL
        )`);
        // Insertar mensaje por defecto si no existe
        db.get('SELECT * FROM informacion_importante WHERE id = 1', (err, row) => {
            if (!row) {
                db.run('INSERT INTO informacion_importante (id, mensaje) VALUES (1, ?)', ['cumpleaños en la semana']);
            }
        });
        // Migraciones para columnas faltantes
        db.get("PRAGMA table_info(tareas)", (err, row) => {
            db.all("PRAGMA table_info(tareas)", (err, columns) => {
                if (!columns.find(c => c.name === 'fecha_entrega')) {
                    db.run('ALTER TABLE tareas ADD COLUMN fecha_entrega TEXT');
                }
            });
        });
        db.get("PRAGMA table_info(usuarios)", (err, row) => {
            db.all("PRAGMA table_info(usuarios)", (err, columns) => {
                if (!columns.find(c => c.name === 'rol_id')) {
                    db.run('ALTER TABLE usuarios ADD COLUMN rol_id INTEGER DEFAULT 2');
                }
            });
        });
    }
});

// --- Middleware de Autorización por Rol ---
function requireRole(roles) {
    return (req, res, next) => {
        const { user } = req.body;
        if (!user || !roles.includes(user.rol_id)) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        next();
    };
}

// --- Middleware de autenticación ---
function authMiddleware(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Token requerido' });
    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Token inválido' });
    const JWT_SECRET = process.env.JWT_SECRET || 'secreto_super_seguro';
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Token inválido' });
        req.user = user;
        next();
    });
}

// --- Rutas de la API ---
// Registro de usuarios
app.post('/api/registro', async (req, res) => {
    const { nombre, email, password, rol_id = 2 } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = 'INSERT INTO usuarios (nombre, email, password, rol_id) VALUES (?, ?, ?, ?)';
    db.run(sql, [nombre, email, hashedPassword, rol_id], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.status(201).json({ id: this.lastID });
    });
});

// Login de usuarios
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    const sql = 'SELECT * FROM usuarios WHERE email = ?';
    db.get(sql, [email], async (err, user) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!user) {
            return res.status(400).json({ error: 'Usuario no encontrado' });
        }
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Contraseña incorrecta' });
        }
        const JWT_SECRET = process.env.JWT_SECRET || 'secreto_super_seguro';
        const token = jwt.sign({ id: user.id, nombre: user.nombre, rol_id: user.rol_id }, JWT_SECRET, { expiresIn: '8h' });
        res.json({ token, usuario: { id: user.id, nombre: user.nombre, email: user.email, rol_id: user.rol_id } });
    });
});

// Obtener todos los usuarios (solo roles 1, 3, 6)
app.get('/api/usuarios', (req, res) => {
    db.all('SELECT id, nombre, email, rol_id FROM usuarios', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Editar usuario (solo roles 1, 3, 6)
app.put('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    const { nombre, email, rol_id, password } = req.body;
    if (!nombre || !email || !rol_id) {
        return res.status(400).json({ error: 'Nombre, email y rol son obligatorios' });
    }
    // Si se envía password no vacío, actualizarla también
    if (password && password.trim() !== '') {
        const hashedPassword = bcrypt.hashSync(password, 10);
        db.run('UPDATE usuarios SET nombre = ?, email = ?, rol_id = ?, password = ? WHERE id = ?', [nombre, email, rol_id, hashedPassword, id], function(err) {
            if (err) return res.status(500).json({ error: 'Error al actualizar el usuario' });
            if (this.changes === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
            res.json({ success: true });
        });
    } else {
        db.run('UPDATE usuarios SET nombre = ?, email = ?, rol_id = ? WHERE id = ?', [nombre, email, rol_id, id], function(err) {
            if (err) return res.status(500).json({ error: 'Error al actualizar el usuario' });
            if (this.changes === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
            res.json({ success: true });
        });
    }
});

// Eliminar usuario (solo roles 1, 3, 6)
app.delete('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM usuarios WHERE id = ?', [id], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.json({ message: 'Usuario eliminado', changes: this.changes });
    });
});

// Obtener todas las tareas (sin filtrar por usuario_id)
app.get('/api/tareas/:usuario_id', (req, res) => {
    const sql = `
      SELECT t.*, u.nombre as usuario_nombre
      FROM tareas t
      LEFT JOIN usuarios u ON t.usuario_id = u.id
    `;
    db.all(sql, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Crear una nueva tarea
app.post('/api/tareas', authMiddleware, (req, res) => {
        const { titulo, descripcion, usuario_id, fecha_entrega, areas_responsables } = req.body;
        // Permitir también a Coordinador Operativo (2) y Coordinador Comercial (4)
        const rolesCreador = [1, 2, 3, 4, 6]; // Director Operativo, Coordinador Operativo, Director Comercial, Coordinador Comercial, Gerencia
        if (!rolesCreador.includes(req.user.rol_id)) {
                return res.status(403).json({ error: 'No tienes permiso para crear tareas' });
        }
        // Asignar área actual según el rol del usuario que crea la tarea
        const rolAreaMap = {
                1: 1, // Director Operativo -> Operación
                2: 1, // Coordinador Operativo -> Operación
                3: 3, // Director Comercial -> Comercial
                4: 3, // Coordinador Comercial -> Comercial
            5: 2, // Auxiliar Comercial/Almacén -> Almacén
            7: 4  // Contabilidad -> Contabilidad
        };
        const areaActual = rolAreaMap[req.user.rol_id] || 1;
    const now = new Date();
    const fechaLocal = now.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T');
    const sql = 'INSERT INTO tareas (titulo, descripcion, usuario_id, fecha_entrega, area_actual_id, estado, areas_responsables, fecha_creacion, fecha_actualizacion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)';
    db.run(sql, [titulo, descripcion, usuario_id, fecha_entrega, areaActual, 'Pendiente', JSON.stringify(areas_responsables || []), fechaLocal, fechaLocal], function(err) {
                if (err) {
                        return res.status(400).json({ error: err.message });
                }
                const tareaId = this.lastID;
                // Insertar en historial un registro "Pendiente" para cada área responsable
                let areas = [];
                try {
                    areas = Array.isArray(areas_responsables) ? areas_responsables : JSON.parse(areas_responsables || '[]');
                } catch (e) { areas = []; }
                if (areas.length > 0) {
                    const placeholders = areas.map(() => '(?, ?, ?, ?, ?, ?)').join(',');
                    const values = [];
                    areas.forEach(areaId => {
                        // tarea_id, area_id, usuario_id, comentario, estado, fecha
                        values.push(tareaId, areaId, usuario_id, '', 'Pendiente', fechaLocal);
                    });
                    db.run('INSERT INTO historial (tarea_id, area_id, usuario_id, comentario, estado, fecha) VALUES ' + placeholders, values, (err2) => {
                        // No detener por error aquí
                        res.status(201).json({ id: tareaId, titulo, descripcion, completada: 0, fecha_entrega, area_actual_id: areaActual });
                    });
                } else {
                    res.status(201).json({ id: tareaId, titulo, descripcion, completada: 0, fecha_entrega, area_actual_id: areaActual });
                }
        });
});

// Actualizar una tarea (protegida y usando req.user.id)
app.put('/api/tareas/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    const { titulo, descripcion, estado, fecha_entrega, comentario } = req.body;
    // Mapeo de roles a áreas
    const rolAreaMap = {
        1: 1, // Director Operativo -> Operación
        2: 1, // Coordinador Operativo -> Operación
        3: 3, // Director Comercial -> Comercial
        4: 3, // Coordinador Comercial -> Comercial
        5: 2, // Auxiliar Comercial/Almacén -> Almacén
        7: 4  // Contabilidad -> Contabilidad
    };
    const areaActualActualizar = rolAreaMap[req.user.rol_id] || 1;
    // Verificar si el área del usuario está en areas_responsables
    db.get('SELECT areas_responsables FROM tareas WHERE id = ?', [id], (err, row) => {
        if (err || !row) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }
        let areasResp = [];
        try {
            areasResp = JSON.parse(row.areas_responsables || '[]');
        } catch (e) {}
        if (!areasResp.includes(areaActualActualizar)) {
            return res.status(403).json({ error: 'No tienes permiso para editar esta tarea' });
        }
    const now = new Date();
    const fechaLocal = now.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T');
    const sql = 'UPDATE tareas SET titulo = ?, descripcion = ?, estado = ?, fecha_entrega = ?, area_actual_id = ?, fecha_actualizacion = ? WHERE id = ?';
    db.run(sql, [titulo, descripcion, estado, fecha_entrega, areaActualActualizar, fechaLocal, id], function(err) {
            if (err) {
                return res.status(400).json({ error: err.message });
            }
            // Registrar en historial usando el usuario autenticado y el área según su rol
            if (req.user && req.user.id) {
                // incluir fecha explícita para mantener la misma zona horaria
                db.run(
                    'INSERT INTO historial (tarea_id, area_id, usuario_id, comentario, estado, fecha) VALUES (?, ?, ?, ?, ?, ?)',
                    [id, areaActualActualizar, req.user.id, comentario || '', estado, fechaLocal]
                );
            }
            res.json({ message: 'Tarea actualizada', changes: this.changes });
        });
    });
});

// Eliminar una tarea (protegida y con control de rol)
app.delete('/api/tareas/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    // Roles autorizados para eliminar tareas
    const rolesEliminar = [1, 3, 4, 6];
    if (!rolesEliminar.includes(req.user.rol_id)) {
        return res.status(403).json({ error: 'No tienes permiso para eliminar tareas' });
    }
    db.run('DELETE FROM tareas WHERE id = ?', [id], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.json({ message: 'Tarea eliminada', changes: this.changes });
    });
});

// Endpoint para obtener el historial de una tarea
app.get('/api/tareas/:id/historial', (req, res) => {
    const { id } = req.params;
    const sql = `SELECT h.id, h.fecha, h.estado, h.comentario, a.nombre as area, u.nombre as usuario
                 FROM historial h
                 LEFT JOIN areas a ON h.area_id = a.id
                 LEFT JOIN usuarios u ON h.usuario_id = u.id
                 WHERE h.tarea_id = ?
                 ORDER BY h.fecha ASC`;
    db.all(sql, [id], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Obtener información importante
app.get('/api/informacion', (req, res) => {
    db.get('SELECT mensaje FROM mensaje_semanal WHERE id = 1', (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!row) {
            return res.status(404).json({ error: 'No se encontró el registro de mensaje semanal' });
        }
        res.json({ mensaje: row.mensaje });
    });
});

// Actualizar mensaje semanal (solo roles 1, 3, 6)
app.put('/api/informacion', (req, res) => {
    const { mensaje } = req.body;
    db.run('UPDATE mensaje_semanal SET mensaje = ? WHERE id = 1', [mensaje], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.json({ message: 'Mensaje semanal actualizado', changes: this.changes });
    });
});

// Endpoint para obtener todos los roles
app.get('/api/roles', (req, res) => {
    db.all('SELECT id, nombre FROM roles', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: 'Error al obtener los roles' });
        }
        res.json(rows);
    });
});

// Endpoint para obtener el mensaje de información importante
app.get('/api/informacion-importante', (req, res) => {
    db.get('SELECT mensaje FROM informacion_importante WHERE id = 1', (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!row) {
            return res.status(404).json({ error: 'No se encontró el registro de información importante' });
        }
        res.json({ mensaje: row.mensaje });
    });
});

// Actualizar información importante (solo roles 1, 3, 6)
app.put('/api/informacion-importante', (req, res) => {
    const { mensaje } = req.body;
    db.run('UPDATE informacion_importante SET mensaje = ? WHERE id = 1', [mensaje], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.json({ message: 'Información importante actualizada', changes: this.changes });
    });
});

// Crear tabla mensaje_semanal si no existe
const crearTablaMensajeSemanal = () => {
    db.run(`CREATE TABLE IF NOT EXISTS mensaje_semanal (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        mensaje TEXT NOT NULL
    )`, [], (err) => {
        if (!err) {
            // Insertar mensaje semanal por defecto si no existe
            db.get('SELECT * FROM mensaje_semanal WHERE id = 1', (err, row) => {
                if (!row) {
                    db.run('INSERT INTO mensaje_semanal (id, mensaje) VALUES (1, ?)', ['Mensaje semanal de ejemplo']);
                }
            });
        }
    });
};
crearTablaMensajeSemanal();

// --- Iniciar el Servidor ---
app.listen(PORT, () => {
    console.log(`¡Servidor del backend corriendo exitosamente en http://localhost:${PORT}`);
});

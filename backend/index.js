// Importaciones de módulos
import express from 'express';
import cors from 'cors';
import sqlite3Base from 'sqlite3';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';
import cron from 'node-cron';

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
        // Crear tablas auxiliares si no existen para evitar errores en consultas
        db.run(`CREATE TABLE IF NOT EXISTS areas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS roles (
            id INTEGER PRIMARY KEY,
            nombre TEXT
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS historial (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tarea_id INTEGER,
            area_id INTEGER,
            usuario_id INTEGER,
            comentario TEXT,
            estado TEXT,
            fecha TEXT,
            maquina_equipo TEXT,
            tarea_descripcion TEXT
        )`);
        // Tabla para notificaciones por tarea/área
        db.run(`CREATE TABLE IF NOT EXISTS task_area_notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tarea_id INTEGER NOT NULL,
            area_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            read_at TEXT
        )`);
        // Tabla para notificaciones directas a usuarios (menciones con @usuario)
        db.run(`CREATE TABLE IF NOT EXISTS task_user_notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tarea_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            read_at TEXT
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
        // Añadir columna archived para marcar tareas archivadas (no se muestran en listado)
        db.get("PRAGMA table_info(tareas)", (errA, rowA) => {
            db.all("PRAGMA table_info(tareas)", (errCols, columnsCols) => {
                if (!columnsCols.find(c => c.name === 'archived')) {
                    db.run('ALTER TABLE tareas ADD COLUMN archived INTEGER DEFAULT 0');
                }
            });
        });
        // Añadir columna maquina_equipo si no existe
        db.get("PRAGMA table_info(tareas)", (err2, row2) => {
            db.all("PRAGMA table_info(tareas)", (err3, columns3) => {
                if (!columns3.find(c => c.name === 'maquina_equipo')) {
                    db.run("ALTER TABLE tareas ADD COLUMN maquina_equipo TEXT");
                }
            });
        });
        // Asegurarnos de que la tabla historial tenga columnas para máquina y descripción
        db.all("PRAGMA table_info(historial)", (errCols, cols) => {
            const hasMaquina = cols && cols.find(c => c.name === 'maquina_equipo');
            const hasDesc = cols && cols.find(c => c.name === 'tarea_descripcion');
            db.serialize(() => {
                if (!hasMaquina) {
                    db.run("ALTER TABLE historial ADD COLUMN maquina_equipo TEXT", [], (errA) => {
                        if (errA) console.error('Error agregando columna maquina_equipo a historial:', errA.message);
                    });
                }
                if (!hasDesc) {
                    db.run("ALTER TABLE historial ADD COLUMN tarea_descripcion TEXT", [], (errB) => {
                        if (errB) console.error('Error agregando columna tarea_descripcion a historial:', errB.message);
                    });
                }
                // Backfill after possible ALTERs (secuencial por serialize)
                db.run("UPDATE historial SET maquina_equipo = (SELECT maquina_equipo FROM tareas WHERE tareas.id = historial.tarea_id) WHERE maquina_equipo IS NULL", [], function(errU) {
                    if (errU) console.error('Error al backfill maquina_equipo:', errU.message);
                });
                db.run("UPDATE historial SET tarea_descripcion = (SELECT descripcion FROM tareas WHERE tareas.id = historial.tarea_id) WHERE tarea_descripcion IS NULL", [], function(errV) {
                    if (errV) console.error('Error al backfill tarea_descripcion:', errV.message);
                });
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

// Mapeo central de roles a áreas (usar aquí para mantener consistencia)
const ROLE_AREA_MAP = {
    1: 1, // Director Operativo -> Operación
    2: 1, // Coordinador Operativo -> Operación
    3: 3, // Director Comercial -> Comercial
    4: 3, // Coordinador Comercial -> Comercial
    5: 2, // Auxiliar Comercial/Almacén -> Almacén
    6: 5, // Gerencia -> Administración (corrección solicitada)
    7: 4  // Contabilidad -> Contabilidad
};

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

// Unarchive a task (only directors and gerencia)
app.put('/api/tareas/:id/unarchive', authMiddleware, (req, res) => {
    const { id } = req.params;
    const allowedRoles = [1, 3, 6]; // Directores y Gerencia
    if (!allowedRoles.includes(req.user.rol_id)) return res.status(403).json({ error: 'No autorizado' });
    db.get('SELECT id FROM tareas WHERE id = ?', [id], (err, tarea) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });
        db.run('UPDATE tareas SET archived = 0 WHERE id = ?', [id], function(uErr) {
            if (uErr) return res.status(500).json({ error: uErr.message });
            res.json({ message: 'Tarea desarchivada', changes: this.changes });
        });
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

// Obtener todos los usuarios (autenticado)
app.get('/api/usuarios', authMiddleware, (req, res) => {
    db.all('SELECT id, nombre, email, rol_id FROM usuarios', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Crear usuario por admin (roles 1,3,6)
app.post('/api/usuarios', authMiddleware, async (req, res) => {
    const rolesPermitidos = [1, 3, 6];
    if (!rolesPermitidos.includes(req.user.rol_id)) return res.status(403).json({ error: 'No autorizado' });
    const { nombre, email, password, rol_id = 2 } = req.body;
    if (!nombre || !email || !password) return res.status(400).json({ error: 'Nombre, email y password son obligatorios' });
    try {
        const hashed = await bcrypt.hash(password, 10);
        db.run('INSERT INTO usuarios (nombre, email, password, rol_id) VALUES (?, ?, ?, ?)', [nombre, email, hashed, rol_id], function(err) {
            if (err) return res.status(400).json({ error: err.message });
            res.status(201).json({ id: this.lastID });
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Editar usuario (solo roles 1, 3, 6)
app.put('/api/usuarios/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    const { nombre, email, rol_id, password } = req.body;
    // Sólo roles autorizados pueden editar usuarios
    const rolesPermitidos = [1, 3, 6];
    if (!rolesPermitidos.includes(req.user.rol_id)) return res.status(403).json({ error: 'No autorizado' });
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
app.delete('/api/usuarios/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    const rolesPermitidos = [1, 3, 6];
    if (!rolesPermitidos.includes(req.user.rol_id)) return res.status(403).json({ error: 'No autorizado' });
    db.run('DELETE FROM usuarios WHERE id = ?', [id], function(err) {
        if (err) {
            return res.status(400).json({ error: err.message });
        }
        res.json({ message: 'Usuario eliminado', changes: this.changes });
    });
});

// Obtener todas las tareas (sin filtrar por usuario_id)
app.get('/api/tareas/:usuario_id', (req, res) => {
    const { usuario_id } = req.params;
    const includeArchived = String(req.query.include_archived || '').toLowerCase() === '1' || String(req.query.include_archived || '').toLowerCase() === 'true';
    let sql = `SELECT t.*, u.nombre as usuario_nombre FROM tareas t LEFT JOIN usuarios u ON t.usuario_id = u.id`;
    const params = [];
    // Si se pide el id 0 se devuelven todas las tareas (uso público),
    // si se envía otro id se filtra por `usuario_id` para devolver solo las tareas del usuario
    // Excluir tareas archivadas por defecto, a menos que se soliciten mediante query param
    if (usuario_id && usuario_id !== '0') {
        sql += includeArchived ? ' WHERE t.usuario_id = ?' : ' WHERE t.usuario_id = ? AND (t.archived IS NULL OR t.archived = 0)';
        params.push(usuario_id);
    } else {
        sql += includeArchived ? '' : ' WHERE (t.archived IS NULL OR t.archived = 0)';
    }
    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Crear una nueva tarea
app.post('/api/tareas', authMiddleware, (req, res) => {
        const { titulo, descripcion, usuario_id, fecha_entrega, areas_responsables } = req.body;
        // Permitir también a Coordinador Operativo (2), Coordinador Comercial (4) y Contabilidad (7)
        const rolesCreador = [1, 2, 3, 4, 6, 7]; // Director Operativo, Coordinador Operativo, Director Comercial, Coordinador Comercial, Gerencia, Contabilidad
        // Si el rol no está en la lista, permitimos también un usuario específico por email (info@airecomed.com)
        db.get('SELECT email FROM usuarios WHERE id = ?', [req.user.id], (errUser, userRow) => {
            if (errUser) return res.status(500).json({ error: 'Error consultando usuario' });
            const userEmail = userRow && userRow.email ? String(userRow.email).toLowerCase() : '';
            if (!rolesCreador.includes(req.user.rol_id) && userEmail !== 'info@airecomed.com') {
                return res.status(403).json({ error: 'No tienes permiso para crear tareas' });
            }
            // Asignar área actual según el rol del usuario que crea la tarea (usar mapeo central)
            const areaActual = ROLE_AREA_MAP[req.user.rol_id] || 1;
            const now = new Date();
            const fechaLocal = now.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T');
            const maquinaEquipo = req.body.maquina_equipo || req.body.maquina || req.body.equipo || null;
            const sql = 'INSERT INTO tareas (titulo, descripcion, usuario_id, fecha_entrega, area_actual_id, maquina_equipo, estado, areas_responsables, fecha_creacion, fecha_actualizacion) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
            db.run(sql, [titulo, descripcion, usuario_id, fecha_entrega, areaActual, maquinaEquipo, 'Pendiente', JSON.stringify(areas_responsables || []), fechaLocal, fechaLocal], function(err) {
                if (err) {
                    return res.status(400).json({ error: err.message });
                }
                const tareaId = this.lastID;
                // No insertar historial automáticamente al crear la tarea. Las marcas de 'visto' se generan cuando el área revisa la tarea.
                res.status(201).json({ id: tareaId, titulo, descripcion, completada: 0, fecha_entrega, area_actual_id: areaActual });
            });
        });
});

// Actualizar una tarea (protegida y usando req.user.id)
app.put('/api/tareas/:id', authMiddleware, (req, res) => {
    const { id } = req.params;
    const { titulo, descripcion, estado, fecha_entrega, comentario, maquina_equipo, maquina, equipo } = req.body;
    // Determinar el área del usuario que intenta actualizar (usar mapeo central)
    const areaActualActualizar = ROLE_AREA_MAP[req.user.rol_id] || 1;
    // Verificar si el área del usuario está en areas_responsables
    db.get('SELECT areas_responsables FROM tareas WHERE id = ?', [id], (err, row) => {
        if (err || !row) {
            return res.status(404).json({ error: 'Tarea no encontrada' });
        }
        let areasResp = [];
        try {
            areasResp = JSON.parse(row.areas_responsables || '[]');
        } catch (e) {}
        // Permitir excepción para usuario coordinador.operativo@airecomed.com
        db.get('SELECT email FROM usuarios WHERE id = ?', [req.user.id], (errUser, userRow) => {
            if (errUser) return res.status(500).json({ error: 'Error consultando usuario' });
            const userEmail = (userRow && userRow.email) ? String(userRow.email).toLowerCase() : '';
            const isOperativoCoordinator = userEmail === 'coordinador.operativo@airecomed.com';
            if (!areasResp.includes(areaActualActualizar) && !isOperativoCoordinator) {
                return res.status(403).json({ error: 'No tienes permiso para editar esta tarea' });
            }

            const now = new Date();
            const fechaLocal = now.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T');
            const maquinaEquipoUpd = maquina_equipo || maquina || equipo || null;
            const sql = 'UPDATE tareas SET titulo = ?, descripcion = ?, estado = ?, fecha_entrega = ?, area_actual_id = ?, maquina_equipo = ?, fecha_actualizacion = ? WHERE id = ?';
            db.run(sql, [titulo, descripcion, estado, fecha_entrega, areaActualActualizar, maquinaEquipoUpd, fechaLocal, id], function(err) {
                if (err) {
                    return res.status(400).json({ error: err.message });
                }
                // Registrar en historial usando el usuario autenticado y el área según su rol
                if (req.user && req.user.id) {
                    // incluir fecha explícita para mantener la misma zona horaria
                    // además guardar snapshot de maquina_equipo y descripcion
                    db.run(
                        'INSERT INTO historial (tarea_id, area_id, usuario_id, comentario, estado, fecha, maquina_equipo, tarea_descripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                        [id, areaActualActualizar, req.user.id, comentario || '', estado, fechaLocal, maquinaEquipoUpd, descripcion || '']
                    );
                    // Si la petición incluye menciones de áreas, crear notificaciones para esas áreas
                    try {
                        const mentions = Array.isArray(req.body.mentions_areas) ? req.body.mentions_areas : [];
                        mentions.forEach(aid => {
                            // insertar notificación solo si no existe una no leída similar
                            db.get('SELECT id FROM task_area_notifications WHERE tarea_id = ? AND area_id = ? AND read_at IS NULL', [id, aid], (errN, rowN) => {
                                if (!rowN) {
                                    db.run('INSERT INTO task_area_notifications (tarea_id, area_id, created_at) VALUES (?, ?, ?)', [id, aid, fechaLocal]);
                                }
                            });
                        });
                        // Procesar menciones directas a usuarios si las hay
                        try {
                            const mentions_users = Array.isArray(req.body.mentions_users) ? req.body.mentions_users : [];
                            mentions_users.forEach(uid => {
                                db.get('SELECT id FROM task_user_notifications WHERE tarea_id = ? AND user_id = ? AND read_at IS NULL', [id, uid], (errU, rowU) => {
                                    if (!rowU) {
                                        db.run('INSERT INTO task_user_notifications (tarea_id, user_id, created_at) VALUES (?, ?, ?)', [id, uid, fechaLocal]);
                                    }
                                });
                            });
                        } catch (e) {
                            console.error('Error procesando menciones de usuarios:', e && e.message ? e.message : e);
                        }
                    } catch (e) {
                        console.error('Error procesando menciones de áreas:', e && e.message ? e.message : e);
                    }
                }
                res.json({ message: 'Tarea actualizada', changes: this.changes });
            });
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
    const sql = `SELECT h.id, h.fecha, h.estado, h.comentario, h.maquina_equipo, h.tarea_descripcion, a.nombre as area, u.nombre as usuario
                 FROM historial h
                 LEFT JOIN areas a ON h.area_id = a.id
                 LEFT JOIN usuarios u ON h.usuario_id = u.id
                 WHERE h.tarea_id = ?
                 ORDER BY h.fecha DESC`;
    db.all(sql, [id], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Endpoint para obtener notificaciones (unread) para una tarea
app.get('/api/tareas/:id/notifications', authMiddleware, (req, res) => {
    const { id } = req.params;
    // Obtener notificaciones por área no leídas para la tarea
    db.all('SELECT area_id FROM task_area_notifications WHERE tarea_id = ? AND read_at IS NULL', [id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const areaIds = (rows || []).map(r => r.area_id);
        // También obtener notificaciones directas a usuarios para esta tarea (filtrar por read_at NULL)
        db.all('SELECT user_id FROM task_user_notifications WHERE tarea_id = ? AND read_at IS NULL', [id], (err2, rows2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            const userIds = (rows2 || []).map(r => r.user_id);
            res.json({ areas: areaIds, users: userIds });
        });
    });
});

// Debug endpoint: listar notificaciones por tarea (requiere auth)
app.get('/api/debug/task_notifications/:tarea_id', authMiddleware, (req, res) => {
    const { tarea_id } = req.params;
    db.all('SELECT id, tarea_id, area_id, created_at, read_at FROM task_area_notifications WHERE tarea_id = ? ORDER BY created_at DESC', [tarea_id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ rows: rows || [] });
    });
});

// Archive a task if all its areas are finalized
app.put('/api/tareas/:id/archive', authMiddleware, (req, res) => {
    const { id } = req.params;
    // Obtener la tarea
    db.get('SELECT * FROM tareas WHERE id = ?', [id], (err, tarea) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });
        let areasResp = [];
        try {
            areasResp = JSON.parse(tarea.areas_responsables || '[]');
        } catch (e) {
            areasResp = [];
        }
        if (!Array.isArray(areasResp) || areasResp.length === 0) return res.status(400).json({ error: 'La tarea no tiene áreas responsables configuradas' });
        // Obtener historial de la tarea y nombres de áreas para mensajes más claros
        db.all('SELECT * FROM historial WHERE tarea_id = ? ORDER BY fecha ASC', [id], (hErr, historialRows) => {
            if (hErr) return res.status(500).json({ error: hErr.message });
            const placeholders = areasResp.map(() => '?').join(',') || '0';
            db.all(`SELECT id, nombre FROM areas WHERE id IN (${placeholders})`, areasResp, (aErr, areaRows) => {
                if (aErr) return res.status(500).json({ error: aErr.message });
                const areaNameMap = {};
                (areaRows || []).forEach(ar => { areaNameMap[ar.id] = ar.nombre; });
                const missingAreas = [];
                const notFinalized = [];
                for (const areaId of areasResp) {
                    const areaName = areaNameMap[areaId] || (`Área ${areaId}`);
                    const rowsForArea = (historialRows || []).filter(h => {
                        try {
                            if (h.area_id && Number(h.area_id) === Number(areaId)) return true;
                        } catch {}
                        if (h.area && String(h.area).toLowerCase() === String(areaName).toLowerCase()) return true;
                        return false;
                    });
                    if (!rowsForArea || rowsForArea.length === 0) {
                        missingAreas.push(areaName);
                        continue;
                    }
                    const last = rowsForArea[rowsForArea.length - 1];
                    const estado = (last && last.estado) ? String(last.estado).toLowerCase() : '';
                    if (!/finaliz/i.test(estado) && !/finalizada|finalizado/.test(estado)) {
                        notFinalized.push(areaName);
                    }
                }
                if (missingAreas.length > 0 || notFinalized.length > 0) {
                    const parts = [];
                    if (missingAreas.length > 0) parts.push(`Sin historial: ${missingAreas.join(', ')}`);
                    if (notFinalized.length > 0) parts.push(`No finalizadas: ${notFinalized.join(', ')}`);
                    return res.status(400).json({ error: parts.join(' | ') });
                }
                // Si llegamos hasta aquí, marcar como archivada
                db.run('UPDATE tareas SET archived = 1 WHERE id = ?', [id], function(uErr) {
                    if (uErr) return res.status(500).json({ error: uErr.message });
                    res.json({ message: 'Tarea archivada', changes: this.changes });
                });
            });
        });
    });
});

// Endpoint para obtener contador de notificaciones pendientes para el área del usuario
app.get('/api/notifications', authMiddleware, (req, res) => {
    const areaId = ROLE_AREA_MAP[req.user.rol_id] || req.user.rol_id || 1;
    db.get('SELECT COUNT(*) as cnt FROM task_area_notifications WHERE area_id = ? AND read_at IS NULL', [areaId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        const areaCnt = (row && row.cnt) ? row.cnt : 0;
        // Contar notificaciones directas al usuario
        db.get('SELECT COUNT(*) as cnt FROM task_user_notifications WHERE user_id = ? AND read_at IS NULL', [req.user.id], (err2, row2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            const userCnt = (row2 && row2.cnt) ? row2.cnt : 0;
            res.json({ count: areaCnt + userCnt, area_count: areaCnt, user_count: userCnt });
        });
    });
});

// Marcar tarea como "vista" por el usuario autenticado (inserta registro en historial con estado 'Pendiente')
app.post('/api/tareas/:id/visto', authMiddleware, (req, res) => {
    const { id } = req.params;
    // Determinar área del usuario que marca como visto (usar mapeo central)
    const areaActual = ROLE_AREA_MAP[req.user.rol_id] || 1;
    const now = new Date();
    const fechaLocal = now.toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T');
    const comentario = req.body.comentario || 'Visto';
    // Antes de insertar, recuperar el estado actual de la tarea para no sobrescribir con 'Pendiente'
    db.get('SELECT estado FROM tareas WHERE id = ?', [id], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        const estadoActualTarea = (row && row.estado) ? row.estado : 'Pendiente';
                        // Insertar en historial usando el estado actual de la tarea (así 'visto' no revierte el progreso)
                        // Insert into historial including current tarea descripcion and maquina (if available)
                        db.get('SELECT descripcion, maquina_equipo FROM tareas WHERE id = ?', [id], (errT, tareaRow) => {
                            const tareaDesc = (tareaRow && tareaRow.descripcion) ? tareaRow.descripcion : '';
                            const tareaMaquina = (tareaRow && tareaRow.maquina_equipo) ? tareaRow.maquina_equipo : null;
                            db.run('INSERT INTO historial (tarea_id, area_id, usuario_id, comentario, estado, fecha, maquina_equipo, tarea_descripcion) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                                [id, areaActual, req.user.id, comentario, estadoActualTarea, fechaLocal, tareaMaquina, tareaDesc], function(err) {
                                    if (err) return res.status(500).json({ error: err.message });
                                    // Marcar notificaciones en task_area_notifications como leídas para el área del usuario
                                                    db.run('UPDATE task_area_notifications SET read_at = ? WHERE tarea_id = ? AND area_id = ? AND read_at IS NULL', [fechaLocal, id, areaActual], function(uErr) {
                                                        if (uErr) console.error('Error marcando notificaciones como áreas leídas:', uErr.message);
                                                        // Marcar notificaciones directas a este usuario como leídas también
                                                        db.run('UPDATE task_user_notifications SET read_at = ? WHERE tarea_id = ? AND user_id = ? AND read_at IS NULL', [fechaLocal, id, req.user.id], function(uErr2) {
                                                            if (uErr2) console.error('Error marcando notificaciones de usuario como leídas:', uErr2.message);
                                                            res.json({ success: true, id: this.lastID });
                                                        });
                                                    });
                                }
                            );
                        });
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

// Opcional: programar exportación semanal automática si se activa mediante variable de entorno
// Para activarla, en el entorno setear ENABLE_WEEKLY_EXPORT=true
// La tarea ejecutará el script backend/scripts/weekly_export.cjs cada domingo a las 03:00 del servidor (configurable)
if (String(process.env.ENABLE_WEEKLY_EXPORT || '').toLowerCase() === 'true') {
    try {
        // cron pattern: minute hour day-of-month month day-of-week (0-6 Sun-Sat). Aquí domingo 03:00
        cron.schedule('0 3 * * 0', async () => {
            console.log('Ejecutando exportación semanal (cron) ...');
            const scriptPath = path.join(__dirname, 'scripts', 'weekly_export.cjs');
            try {
                const { spawn } = await import('child_process');
                const child = spawn('node', [scriptPath], { stdio: 'inherit' });
                child.on('exit', (code) => {
                    console.log('Export script exited with code', code);
                });
            } catch (e) {
                console.error('Error lanzando script de exportación:', e && e.message ? e.message : e);
            }
        });
        console.log('Scheduler semanal activado (ENABLE_WEEKLY_EXPORT=true).');
    } catch (e) {
        console.error('No se pudo activar scheduler semanal:', e && e.message ? e.message : e);
    }
}

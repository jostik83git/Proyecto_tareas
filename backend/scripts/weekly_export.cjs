/*
  weekly_export.cjs
  - Exports two Excel files weekly:
    1) historial_{YYYYMMDD}.xlsx: all historial rows with task snapshot fields
    2) archivadas_{YYYYMMDD}.xlsx: tasks considered "Finalizada" by all their areas
  - Optionally uploads files to Google Drive if environment variables are configured:
      GOOGLE_SERVICE_ACCOUNT_KEY_PATH -> path to service account JSON (or set GOOGLE_SERVICE_ACCOUNT_KEY_JSON with raw JSON)
      DRIVE_TARGET_FOLDER_ID -> Google Drive folder ID to place files into
      DRIVE_UPLOAD_ENABLED -> set to 'true' to enable upload
      DRIVE_OWNER_EMAIL -> target owner/email (for documentation only) - default 'director.comercial@airecomed.com'

  Usage (manual):
    node scripts/weekly_export.cjs

  Scheduling (Windows):
    Use Task Scheduler to run the script once a week. Example Action:
      Program/script: C:\Program Files\nodejs\node.exe
      Add arguments: "c:\Users\josti\Documents\Proyecto tareas airecomed\backend\scripts\weekly_export.cjs"

  NOTE: This script requires the packages `xlsx` and `googleapis` installed in backend.
*/

const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const XLSX = require('xlsx');

const { google } = require('googleapis');
const nodemailer = require('nodemailer');

const DB_PATH = path.join(__dirname, '..', 'database.sqlite');
const EXPORT_DIR = path.join(__dirname, '..', 'exports');
if (!fs.existsSync(EXPORT_DIR)) fs.mkdirSync(EXPORT_DIR, { recursive: true });

function formatDateForFilename(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

function queryAllHistorial(db) {
  return new Promise((resolve, reject) => {
    const sql = `SELECT h.id as historial_id, h.tarea_id, h.fecha, h.estado, h.comentario, h.maquina_equipo, h.tarea_descripcion, a.nombre as area, u.nombre as usuario, t.titulo as tarea_titulo
                 FROM historial h
                 LEFT JOIN areas a ON h.area_id = a.id
                 LEFT JOIN usuarios u ON h.usuario_id = u.id
                 LEFT JOIN tareas t ON t.id = h.tarea_id
                 ORDER BY h.fecha ASC`;
    db.all(sql, [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

function queryAllTareas(db) {
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM tareas', [], (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

function queryHistorialForTarea(db, tareaId) {
  return new Promise((resolve, reject) => {
    db.all('SELECT * FROM historial WHERE tarea_id = ? ORDER BY fecha ASC', [tareaId], (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

function isTaskFullyFinalizada(tarea, historialRows) {
  // tarea.areas_responsables stored as TEXT (JSON array) or null
  let areasResp = [];
  try {
    areasResp = JSON.parse(tarea.areas_responsables || '[]');
  } catch (e) {
    areasResp = [];
  }
  // If no areas_responsables provided, fall back to consider task not archivable here
  if (!Array.isArray(areasResp) || areasResp.length === 0) return false;

  // For each area id, check the last historial row with that area_id has estado indicating finalizada
  for (const areaId of areasResp) {
    // find last row where area_id == areaId
    const rowsForArea = historialRows.filter(h => Number(h.area_id) === Number(areaId));
    if (!rowsForArea || rowsForArea.length === 0) return false;
    const last = rowsForArea[rowsForArea.length - 1];
    const estado = (last.estado || '').toString().toLowerCase();
    if (!/finaliz/i.test(estado) && !/finalizada|finalizado/.test(estado)) return false;
  }
  return true;
}

async function buildAndSaveExcel(filename, sheetName, jsonArray) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(jsonArray);
  XLSX.utils.book_append_sheet(wb, ws, sheetName || 'Sheet1');
  const fullPath = path.join(EXPORT_DIR, filename);
  XLSX.writeFile(wb, fullPath);
  return fullPath;
}

async function uploadToDrive(filePath, fileName) {
  const enabled = String(process.env.DRIVE_UPLOAD_ENABLED || '').toLowerCase() === 'true';
  if (!enabled) {
    console.log('Drive upload disabled (set DRIVE_UPLOAD_ENABLED=true to enable).');
    return null;
  }
  const serviceKeyPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || null;
  const serviceKeyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON || null;
  const folderId = process.env.DRIVE_TARGET_FOLDER_ID || null;
  if (!folderId) {
    throw new Error('DRIVE_TARGET_FOLDER_ID is required to upload files to Drive');
  }

  let key;
  if (serviceKeyJson) {
    key = JSON.parse(serviceKeyJson);
  } else if (serviceKeyPath && fs.existsSync(serviceKeyPath)) {
    key = JSON.parse(fs.readFileSync(serviceKeyPath, 'utf8'));
  } else {
    throw new Error('Google service account key not provided. Set GOOGLE_SERVICE_ACCOUNT_KEY_PATH or GOOGLE_SERVICE_ACCOUNT_KEY_JSON');
  }

  const jwtClient = new google.auth.JWT(
    key.client_email,
    null,
    key.private_key,
    ['https://www.googleapis.com/auth/drive.file']
  );

  await jwtClient.authorize();
  const drive = google.drive({ version: 'v3', auth: jwtClient });

  const fileMetadata = {
    name: fileName,
    parents: [folderId]
  };
  const media = {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    body: fs.createReadStream(filePath)
  };

  const res = await drive.files.create({ resource: fileMetadata, media, fields: 'id,name' });
  console.log('Uploaded to Drive:', res.data);
  return res.data;
}

(async function main() {
  const now = new Date();
  const dateStr = formatDateForFilename(now);
  const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
    if (err) {
      console.error('Error opening DB:', err.message);
      process.exit(1);
    }
  });

  try {
    console.log('Querying historial...');
    const historial = await queryAllHistorial(db);
    const historialForExcel = historial.map(h => ({
      historial_id: h.historial_id,
      tarea_id: h.tarea_id,
      tarea_titulo: h.tarea_titulo,
      fecha: h.fecha,
      area: h.area,
      usuario: h.usuario,
      estado: h.estado,
      comentario: h.comentario,
      maquina_equipo: h.maquina_equipo,
      tarea_descripcion: h.tarea_descripcion
    }));

    const historialFile = `historial_${dateStr}.xlsx`;
    const historialFull = await buildAndSaveExcel(historialFile, 'Historial', historialForExcel);
    console.log('Historial exported to', historialFull);

    // Build archivadas: tasks fully finalized by their areas
    console.log('Querying tareas...');
    const tareas = await queryAllTareas(db);
    const archivadasRows = [];
    for (const tarea of tareas) {
      const histForT = await queryHistorialForTarea(db, tarea.id);
      if (isTaskFullyFinalizada(tarea, histForT)) {
        archivadasRows.push({
          id: tarea.id,
          titulo: tarea.titulo,
          descripcion: tarea.descripcion,
          fecha_creacion: tarea.fecha_creacion,
          fecha_actualizacion: tarea.fecha_actualizacion,
          fecha_entrega: tarea.fecha_entrega,
          maquina_equipo: tarea.maquina_equipo,
          areas_responsables: tarea.areas_responsables
        });
      }
    }

    const archivadasFile = `archivadas_${dateStr}.xlsx`;
    const archivadasFull = await buildAndSaveExcel(archivadasFile, 'Archivadas', archivadasRows);
    console.log('Archivadas exported to', archivadasFull);

    // Prefer emailing the files via SMTP if SMTP env vars are provided
    const smtpHost = process.env.SMTP_HOST || null;
    const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : null;
    const smtpUser = process.env.SMTP_USER || null;
    const smtpPass = process.env.SMTP_PASS || null;
    const emailTo = process.env.EMAIL_TO || 'director.comercial@airecomed.com';
    const emailFrom = process.env.EMAIL_FROM || (smtpUser || 'no-reply@airecomed.com');

    async function sendEmailWithAttachments(files) {
      if (!smtpHost || !smtpPort || !smtpUser || !smtpPass) {
        console.log('SMTP not configured (set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS). Skipping email delivery.');
        return null;
      }
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465, // true for 465, false for other ports
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });

      const attachments = files.map(f => ({ filename: path.basename(f), path: f }));
      const subject = `Export semanal de tareas - ${dateStr}`;
      const text = `Adjunto el historial de tareas y el archivo de tareas archivadas generado el ${dateStr}.`;

      const info = await transporter.sendMail({
        from: emailFrom,
        to: emailTo,
        subject,
        text,
        attachments
      });
      console.log('Email enviado:', info.messageId || info);
      return info;
    }

    try {
      const emailRes = await sendEmailWithAttachments([historialFull, archivadasFull]).catch(e => { throw e; });
      if (emailRes) console.log('Email delivery completed.');
    } catch (e) {
      console.error('Email send failed:', e && e.message ? e.message : e);
      // Fallback: try Drive upload if configured
      try {
        const uploadedHist = await uploadToDrive(historialFull, historialFile).catch(() => null);
        const uploadedArch = await uploadToDrive(archivadasFull, archivadasFile).catch(() => null);
        if (uploadedHist || uploadedArch) console.log('Drive upload completed as fallback.');
      } catch (e2) {
        console.error('Fallback Drive upload failed:', e2 && e2.message ? e2.message : e2);
      }
    }

    console.log('Weekly export completed successfully.');
  } catch (e) {
    console.error('Error during export:', e.message || e);
  } finally {
    db.close();
  }
})();

const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
// Serve static frontend files from the same directory
app.use(express.static(__dirname));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://admin:password@localhost:5432/inventory',
});

// Database Initialization and Migration
async function initDB() {
  let retries = 5;
  while(retries > 0) {
    try {
      await pool.query('SELECT 1');
      console.log('Connected to PostgreSQL successfully.');
      break;
    } catch (err) {
      console.log('Waiting for PostgreSQL to be ready...', retries);
      retries -= 1;
      await new Promise(res => setTimeout(res, 2000));
    }
  }

  // Create tables
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      password VARCHAR(100) NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sectors (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) UNIQUE NOT NULL,
      width INT NOT NULL,
      height INT NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS desks (
      id SERIAL PRIMARY KEY,
      sector_id INT REFERENCES sectors(id) ON DELETE CASCADE,
      row_index INT NOT NULL,
      col_index INT NOT NULL,
      element_type VARCHAR(50) DEFAULT 'desk',
      UNIQUE(sector_id, row_index, col_index)
    );
  `);
  
  try {
    await pool.query("ALTER TABLE desks ADD COLUMN element_type VARCHAR(50) DEFAULT 'desk';");
  } catch (err) {
    // Column might already exist
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS items (
      id SERIAL PRIMARY KEY,
      desk_id INT REFERENCES desks(id) ON DELETE CASCADE,
      type VARCHAR(50) NOT NULL,
      description VARCHAR(255) NOT NULL,
      user_name VARCHAR(100),
      multi_user BOOLEAN DEFAULT FALSE
    );
  `);
  
  try {
    await pool.query("ALTER TABLE items ADD COLUMN multi_user BOOLEAN DEFAULT FALSE;");
  } catch (err) {}

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      sector_id INT REFERENCES sectors(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed Default Admin User
  await pool.query(`
    INSERT INTO users (username, password) 
    VALUES ('admin', '123') 
    ON CONFLICT (username) DO NOTHING;
  `);

  // Seed Requested Sectors (and remove old ones if needed, but since it's a fresh DB, just add them)
  const initialSectors = [
    'Jucerja', 'Degav', 'T.i', 'CCB', 'SUB-JAIR', 
    'GABINETE', 'SALA NOTA FISCAL', 'SALA MEI', 
    'AUDITORIA', 'PLANTAO FISCAL', 'ISS', 'ALVARA',
    'Protocolo', 'Balcão', 'Arrecadação', 'Pendencia', 
    'Divida Ativa', 'Cadastro', 'Salão da entrada'
  ];

  for (const sName of initialSectors) {
    await pool.query(`
      INSERT INTO sectors (name, width, height) 
      VALUES ($1, 10, 10) 
      ON CONFLICT (name) DO NOTHING;
    `, [sName]);
  }

  console.log('Database initialization and seeding complete.');
}

initDB().catch(console.error);

// --- API ROUTES ---

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE username = $1 AND password = $2', [username, password]);
    if (result.rows.length > 0) {
      res.json({ success: true, user: username });
    } else {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all sectors with total desks
app.get('/api/sectors', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT s.id, s.name, s.width, s.height, COUNT(d.id) as desk_count 
      FROM sectors s
      LEFT JOIN desks d ON s.id = d.sector_id AND d.element_type != 'door'
      GROUP BY s.id
      ORDER BY s.id
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get total stats
app.get('/api/stats', async (req, res) => {
  try {
    const pcCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'PC'");
    const monitorCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'Monitor'");
    const printerCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'Impressora'");
    
    res.json({
      pcs: parseInt(pcCount.rows[0].count),
      monitors: parseInt(monitorCount.rows[0].count),
      printers: parseInt(printerCount.rows[0].count)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get a single sector's map data (desks and items)
app.get('/api/sectors/:id/map', async (req, res) => {
  try {
    const sectorId = req.params.id;
    const sector = await pool.query('SELECT * FROM sectors WHERE id = $1', [sectorId]);
    if (sector.rows.length === 0) return res.status(404).json({ error: 'Sector not found' });
    
    const desksQuery = await pool.query(`
      SELECT d.id as desk_id, d.row_index, d.col_index, d.element_type, i.id as item_id, i.type, i.description, i.user_name, i.multi_user
      FROM desks d
      LEFT JOIN items i ON d.id = i.desk_id
      WHERE d.sector_id = $1
    `, [sectorId]);

    // Format data for frontend grid: { "row-col": { id, type, items: [] } }
    const desksMap = {};
    for (const row of desksQuery.rows) {
      const key = `${row.row_index}-${row.col_index}`;
      if (!desksMap[key]) {
        desksMap[key] = { id: row.desk_id, type: row.element_type || 'desk', items: [] };
      }
      if (row.item_id) {
        desksMap[key].items.push({
          id: row.item_id,
          type: row.type,
          description: row.description,
          user_name: row.user_name,
          multi_user: row.multi_user
        });
      }
    }

    res.json({
      sector: sector.rows[0],
      desks: desksMap
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Toggle (Add/Remove) Desk or Element
app.post('/api/desks/toggle', async (req, res) => {
  const { sectorId, r, c, elementType = 'desk' } = req.body;
  try {
    const existing = await pool.query('SELECT id, element_type FROM desks WHERE sector_id = $1 AND row_index = $2 AND col_index = $3', [sectorId, r, c]);
    if (existing.rows.length > 0) {
      const typeLabel = existing.rows[0].element_type === 'door' ? 'Porta' : existing.rows[0].element_type === 'stabilizer' ? 'Estabilizador' : existing.rows[0].element_type === 'printer' ? 'Impressora' : 'Mesa';
      await pool.query('DELETE FROM desks WHERE id = $1', [existing.rows[0].id]);
      await pool.query('INSERT INTO audit_logs (sector_id, description) VALUES ($1, $2)', [sectorId, `${typeLabel} removida(o) (Linha ${r}, Coluna ${c})`]);
      res.json({ action: 'removed' });
    } else {
      const typeLabel = elementType === 'door' ? 'Porta' : elementType === 'stabilizer' ? 'Estabilizador' : elementType === 'printer' ? 'Impressora' : 'Mesa';
      await pool.query('INSERT INTO desks (sector_id, row_index, col_index, element_type) VALUES ($1, $2, $3, $4)', [sectorId, r, c, elementType]);
      await pool.query('INSERT INTO audit_logs (sector_id, description) VALUES ($1, $2)', [sectorId, `${typeLabel} adicionada(o) (Linha ${r}, Coluna ${c})`]);
      res.json({ action: 'added' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add Item to Desk
app.post('/api/items', async (req, res) => {
  const { deskId, type, description, userName, multiUser = false } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO items (desk_id, type, description, user_name, multi_user) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [deskId, type, description, userName, multiUser]
    );
    const deskInfo = await pool.query('SELECT sector_id, row_index, col_index FROM desks WHERE id = $1', [deskId]);
    if (deskInfo.rows.length > 0) {
      const { sector_id, row_index, col_index } = deskInfo.rows[0];
      await pool.query('INSERT INTO audit_logs (sector_id, description) VALUES ($1, $2)', 
        [sector_id, `Equipamento '${type} - ${description}' adicionado na mesa (Linha ${row_index}, Coluna ${col_index})`]);
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Edit Item
app.put('/api/items/:id', async (req, res) => {
  const { type, description, userName, multiUser = false } = req.body;
  try {
    const itemInfo = await pool.query(`
      SELECT i.type, i.description, d.sector_id, d.row_index, d.col_index 
      FROM items i JOIN desks d ON i.desk_id = d.id WHERE i.id = $1
    `, [req.params.id]);

    const result = await pool.query(
      'UPDATE items SET type = $1, description = $2, user_name = $3, multi_user = $4 WHERE id = $5 RETURNING *',
      [type, description, userName, multiUser, req.params.id]
    );

    if (itemInfo.rows.length > 0) {
      const info = itemInfo.rows[0];
      await pool.query('INSERT INTO audit_logs (sector_id, description) VALUES ($1, $2)', 
        [info.sector_id, `Equipamento editado de '${info.type}' para '${type} - ${description}' na mesa (Linha ${info.row_index}, Coluna ${info.col_index})`]);
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Remove Item from Desk
app.delete('/api/items/:id', async (req, res) => {
  try {
    const itemInfo = await pool.query(`
      SELECT i.type, i.description, d.sector_id, d.row_index, d.col_index 
      FROM items i JOIN desks d ON i.desk_id = d.id WHERE i.id = $1
    `, [req.params.id]);

    await pool.query('DELETE FROM items WHERE id = $1', [req.params.id]);

    if (itemInfo.rows.length > 0) {
      const info = itemInfo.rows[0];
      await pool.query('INSERT INTO audit_logs (sector_id, description) VALUES ($1, $2)', 
        [info.sector_id, `Equipamento '${info.type} - ${info.description}' removido da mesa (Linha ${info.row_index}, Coluna ${info.col_index})`]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sectors/:id/logs', async (req, res) => {
  try {
    const logs = await pool.query('SELECT * FROM audit_logs WHERE sector_id = $1 ORDER BY created_at DESC LIMIT 100', [req.params.id]);
    res.json(logs.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Backup System
app.get('/api/backup', async (req, res) => {
  try {
    const backupData = {
      timestamp: new Date().toISOString(),
      sectors: (await pool.query('SELECT * FROM sectors')).rows,
      desks: (await pool.query('SELECT * FROM desks')).rows,
      items: (await pool.query('SELECT * FROM items')).rows,
      audit_logs: (await pool.query('SELECT * FROM audit_logs')).rows
    };
    res.setHeader('Content-disposition', `attachment; filename=backup-inventario-${new Date().toISOString().slice(0,10)}.json`);
    res.setHeader('Content-type', 'application/json');
    res.send(JSON.stringify(backupData, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CSV Export
app.get('/api/export/csv', async (req, res) => {
  try {
    const query = `
      SELECT 
        s.name as "Setor",
        d.element_type as "Local",
        COALESCE(i.type, '-') as "Tipo",
        COALESCE(i.description, '-') as "Descricao",
        COALESCE(i.user_name, '-') as "Usuario",
        CASE WHEN i.multi_user THEN 'Sim' ELSE 'Não' END as "MultiplosUsuarios"
      FROM sectors s
      JOIN desks d ON s.id = d.sector_id
      LEFT JOIN items i ON d.id = i.desk_id
      WHERE d.element_type != 'door'
      ORDER BY s.name, d.id, i.id
    `;
    const result = await pool.query(query);
    
    let csv = '\uFEFF'; // BOM for Excel UTF-8
    csv += 'Setor/Sala;Local no Mapa;Tipo do Equipamento;Descrição/Marca;Usuário;Múltiplos Usuários\n';
    
    result.rows.forEach(row => {
      let local = row.Local === 'desk' ? 'Mesa' : row.Local === 'printer' ? 'Impressora' : row.Local === 'door' ? 'Porta' : row.Local === 'stabilizer' ? 'Estabilizador' : row.Local;
      
      const cols = [
        row.Setor,
        local,
        row.Tipo,
        row.Descricao,
        row.Usuario,
        row.MultiplosUsuarios
      ];
      
      const escapedCols = cols.map(c => `"${String(c).replace(/"/g, '""')}"`);
      csv += escapedCols.join(';') + '\n';
    });

    const pcCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'PC'");
    const monitorCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'Monitor'");
    const printerCount = await pool.query("SELECT COUNT(*) FROM items WHERE type = 'Impressora'");

    csv += '\n';
    csv += 'RESUMO DO INVENTÁRIO TOTAL\n';
    csv += `Computadores (PC);${pcCount.rows[0].count}\n`;
    csv += `Monitores/Telas;${monitorCount.rows[0].count}\n`;
    csv += `Impressoras;${printerCount.rows[0].count}\n`;

    res.setHeader('Content-disposition', `attachment; filename=inventario-export-${new Date().toISOString().slice(0,10)}.csv`);
    res.setHeader('Content-type', 'text/csv; charset=utf-8');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});

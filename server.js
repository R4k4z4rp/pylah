const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database
const db = new sqlite3.Database('./database.db', (err) => {
  if (err) console.error(err.message);
  else {
    console.log('Database siap.');
    db.run(`CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT, image TEXT, category TEXT, nominals TEXT, discount INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_name TEXT, player_id TEXT, nominal INTEGER,
      payment_method TEXT, status TEXT DEFAULT 'pending',
      snap_token TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    // Seed jika kosong
    db.get("SELECT COUNT(*) as count FROM games", (err, row) => {
      if (row && row.count === 0) {
        const games = [
          ["Mobile Legends", "https://play-lh.googleusercontent.com/KLe3Grp6RflxNHkSAQ8d3qUVaSfWYdNyYw_s9J0UqRQ4JU8xQFm_X0eQ_Ke1j6pAKiE", "mobile", "[86,172,344,516,860]", 20],
          ["Free Fire", "https://play-lh.googleusercontent.com/Yd9QOdK8BL6iVUFd7Sx_R8WlDnXoWBzFyYiDdYtPR1RVrHXmJLSRSTX4BKqF_zP4bw", "mobile", "[70,140,355,710]", 15],
          ["PUBG Mobile", "https://play-lh.googleusercontent.com/0FJqNW8p5jUQUvIBGFqDYJ_J1_mkHAqD3nGzYbDNO4bIhHxZmPO2BXgW6EJDnLxGWtk", "mobile", "[135,270,540,1350]", 10],
          ["Valorant", "https://play-lh.googleusercontent.com/bYQ7vVJ0dXgH4l_qvY3g1nEefVG5e7aBD8eJ4_9F1G9FR8o1QGWL4Z7aAXRBjK_RtQ", "pc", "[125,250,625,1250]", 5],
          ["Steam Wallet", "https://store.cloudflare.steamstatic.com/public/shared/images/header/globalheader_logo.png?t=155015", "voucher", "[60000,120000,250000]", 15],
          ["Google Play", "https://play-lh.googleusercontent.com/1-hPxaf6dGxh0ZgIl0fUkpWJqF4QHf5OQrYiVq1X0M8_nNR9Qp0xJfQK0A4_yX4aLg", "voucher", "[50000,100000,150000]", 10]
        ];
        const stmt = db.prepare("INSERT INTO games (name,image,category,nominals,discount) VALUES (?,?,?,?,?)");
        games.forEach(g => stmt.run(g[0],g[1],g[2],g[3],g[4]));
        stmt.finalize();
      }
    });
  }
});

// API
app.get('/api/games', (req, res) => {
  const cat = req.query.category;
  let q = "SELECT * FROM games";
  if (cat && cat !== 'all') q += " WHERE category = ?";
  db.all(q, cat ? [cat] : [], (err, rows) => {
    if (err) return res.status(500).json({error: err.message});
    res.json(rows.map(r => ({...r, nominals: JSON.parse(r.nominals)})));
  });
});

app.post('/api/orders', (req, res) => {
  const { game_name, player_id, nominal, payment_method } = req.body;
  if (!game_name || !player_id || !nominal || !payment_method) return res.status(400).json({error: 'Data tidak lengkap'});
  db.run("INSERT INTO orders (game_name, player_id, nominal, payment_method) VALUES (?,?,?,?)",
    [game_name, player_id, nominal, payment_method], function(err) {
      if (err) return res.status(500).json({error: err.message});
      res.status(201).json({id: this.lastID, game_name, player_id, nominal, payment_method, status: 'pending'});
    });
});

app.post('/api/create-transaction', (req, res) => {
  const { order_id } = req.body;
  const token = `snap-${order_id}-${Date.now()}`;
  db.run("UPDATE orders SET snap_token = ? WHERE id = ?", [token, order_id]);
  res.json({ token, redirect_url: `http://localhost:${PORT}/payment?token=${token}&order_id=${order_id}` });
});

app.post('/api/midtrans/notification', (req, res) => {
  const { order_id, transaction_status } = req.body;
  const newStatus = transaction_status === 'settlement' ? 'success' : 'failed';
  db.run("UPDATE orders SET status = ? WHERE id = ?", [newStatus, order_id]);
  res.json({status: 'ok'});
});

app.get('/payment', (req, res) => {
  const { token, order_id } = req.query;
  res.sendFile(path.join(__dirname, 'public', 'payment.html'));
});

// Admin panel
app.get('/admin', (req, res) => {
  db.all("SELECT * FROM orders ORDER BY created_at DESC LIMIT 20", (err, orders) => {
    if (err) return res.send('Error');
    let html = '<h1>Admin Panel</h1><table border="1"><tr><th>ID</th><th>Game</th><th>ID Pemain</th><th>Nominal</th><th>Pembayaran</th><th>Status</th></tr>';
    orders.forEach(o => html += `<tr><td>${o.id}</td><td>${o.game_name}</td><td>${o.player_id}</td><td>${o.nominal}</td><td>${o.payment_method}</td><td>${o.status}</td></tr>`);
    html += '</table>';
    res.send(html);
  });
});

app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}`));
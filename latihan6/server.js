const express = require('express');
const jwt = require('jsonwebtoken'); // Import library JWT
const path = require('path');        // Import modul path untuk kirim file HTML

const app = express();

app.use(express.json());

// Menyajika file statis (seperti index.html) dari folder public
app.use(express.static('public'));

// --- ROUTE HALAMAN HTML (Ditambahkan sesuai permintaan mentor) ---

// Route 1: Halaman Login
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Route 2: Halaman Konversi Suhu
app.get('/konversi-suhu', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'konversi-suhu.html'));
});

// Redirect otomatis jika akses root (/) ke /login
app.get('/', (req, res) => {
  res.redirect('/login');
});

// -----------------------------------------------------------------

// Secret key & Hardcoded user (Lengkap dengan userId dan role)
const JWT_SECRET = 'secretkey_bebas_diisi_apa_saja';
const DUMMY_USER = {
  userId: 101,
  username: 'niki',
  password: 'niki26',
  role: 'developer'
};

// Middleware: Memeriksa keberadaan dan kevalidan token JWT
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Format: Bearer <TOKEN>

  if (!token) {
    return res.status(401).json({
      status: 'error',
      message: 'Akses ditolak. Token JWT tidak ditemukan.'
    });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({
        status: 'error',
        message: 'Token tidak valid atau sudah kedaluwarsa.'
      });
    }
    req.user = user;
    next();
  });
}

// Endpoint Login: Menerima username & password, lalu generate JWT
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  // Validasi Kredensial Hardcoded
  if (username === DUMMY_USER.username && password === DUMMY_USER.password) {
    // Menyertakan informasi penting dalam payload (userId & role)
    const payload = {
      userId: DUMMY_USER.userId,
      username: DUMMY_USER.username,
      role: DUMMY_USER.role
    };

    // Generate Token
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });

    // Kirim token kembali ke klien
    return res.json({
      status: 'success',
      message: 'Login berhasil!',
      data: {
        token: token
      }
    });
  }

  return res.status(401).json({
    status: 'error',
    message: 'Username atau password salah.'
  });
});

// Helper: Konversi dari satuan apa saja ke Celsius
function toCelsius(value, unit) {
  switch (unit.toLowerCase()) {
    case 'celsius':
    case 'c':
      return value;
    case 'fahrenheit':
    case 'f':
      return (value - 32) * (5 / 9);
    case 'reamur':
    case 'r':
      return value * (5 / 4);
    case 'kelvin':
    case 'k':
      return value - 273.15;
    default:
      return null;
  }
}

// Helper: Konversi dari Celsius ke satuan tujuan
function fromCelsius(celsiusValue, unit) {
  switch (unit.toLowerCase()) {
    case 'celsius':
    case 'c':
      return celsiusValue;
    case 'fahrenheit':
    case 'f':
      return (celsiusValue * (9 / 5)) + 32;
    case 'reamur':
    case 'r':
      return celsiusValue * (4 / 5);
    case 'kelvin':
    case 'k':
      return celsiusValue + 273.15;
    default:
      return null;
  }
}

// Endpoint Dinamis
app.post('/api/convert-temperature', authenticateToken, (req, res) => {
  const { value, from, to } = req.body;

  // 1. Validasi Angka (termasuk jika user kirim "12" string atau "Acelcius" yang tidak valid)
  const numericValue = Number(value);
  
  if (value === undefined || value === null || isNaN(numericValue) || typeof value === 'boolean') {
    return res.status(400).json({
      status: 'error',
      message: 'Nilai suhu tidak valid. Haruskah berupa angka (contoh: 12 atau "12").'
    });
  }

  // 2. Validasi Satuan
  const celsiusValue = toCelsius(numericValue, from);
  if (celsiusValue === null) {
    return res.status(400).json({
      status: 'error',
      message: `Satuan awal '${from}' tidak dikenal. Gunakan: C, F, R, atau K.`
    });
  }

  const resultValue = fromCelsius(celsiusValue, to);
  if (resultValue === null) {
    return res.status(400).json({
      status: 'error',
      message: `Satuan tujuan '${to}' tidak dikenal. Gunakan: C, F, R, atau K.`
    });
  }

  // 3. Response Berhasil
  return res.json({
    status: 'success',
    data: {
      input_value: numericValue,
      from_unit: from.toUpperCase(),
      to_unit: to.toUpperCase(),
      result: Number(resultValue.toFixed(2)) // Pembulatan 2 desimal
    }
  });
});

app.listen(3000, () => {
  console.log('Server berjalan di http://localhost:3000');
});
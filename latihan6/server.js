const express = require('express');
const app = express();

app.use(express.json());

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
app.post('/api/convert-temperature', (req, res) => {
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
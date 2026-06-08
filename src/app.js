const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const clienteRoutes = require('./routes/clienteRoutes');
const tecnicoRoutes = require('./routes/tecnicoRoutes');
const ordenRoutes = require('./routes/ordenRoutes');
const repuestoRoutes = require('./routes/repuestoRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const auditoriaRoutes = require('./routes/auditoriaRoutes'); // <-- IMPORTADO

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'online', message: 'Servidor operativo.' });
});

// CAPAS DE RUTAS DE LA API
app.use('/api/auth', authRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/tecnicos', tecnicoRoutes);
app.use('/api/ordenes', ordenRoutes);
app.use('/api/repuestos', repuestoRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/auditoria', auditoriaRoutes); // <-- MONTAJE DEL ENDPOINT

app.listen(PORT, () => {
  console.log(`🚀 Servidor backend corriendo con éxito en http://localhost:${PORT}`);
});

module.exports = app;
const express = require('express');
const router = express.Router();
const { obtenerEstadisticas } = require('../controllers/dashboardController');
const { verificarToken, requerirRol } = require('../middleware/auth');

// Seguridad: Solo dueños autenticados
router.get('/', verificarToken, requerirRol(['dueño']), obtenerEstadisticas);

module.exports = router;
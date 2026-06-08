const express = require('express');
const router = express.Router();
const { obtenerLogsAuditoria } = require('../controllers/auditoriaController');
const { verificarToken, requerirRol } = require('../middleware/auth');

// Seguridad: Restringido estrictamente a administradores
router.get('/', verificarToken, requerirRol(['admin']), obtenerLogsAuditoria);

module.exports = router;
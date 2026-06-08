const express = require('express');
const router = express.Router();
const { agregarRepuesto } = require('../controllers/repuestoController');
const validate = require('../middleware/validate');
const { repuestoSchema } = require('../schemas/repuestoSchema');
const { verificarToken, requerirRol } = require('../middleware/auth');

// Protegemos la ruta para que solo la maneje el dueño del taller
router.post('/', verificarToken, requerirRol(['dueño']), validate(repuestoSchema), agregarRepuesto);

module.exports = router;
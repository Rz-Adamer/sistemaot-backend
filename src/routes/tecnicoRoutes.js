const express = require('express');
const router = express.Router();
const { crearTecnico, obtenerTecnicos, eliminarTecnico } = require('../controllers/tecnicoController');
const validate = require('../middleware/validate');
const { tecnicoSchema } = require('../schemas/tecnicoSchema');
const { verificarToken, requerirRol } = require('../middleware/auth');

// Bloqueo de seguridad global para estas rutas
router.use(verificarToken);
router.use(requerirRol(['dueño']));

// Endpoints
router.post('/', validate(tecnicoSchema), crearTecnico);
router.get('/', obtenerTecnicos);
router.delete('/:id', eliminarTecnico);

module.exports = router;
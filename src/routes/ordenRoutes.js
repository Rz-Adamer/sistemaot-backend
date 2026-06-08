const express = require('express');
const router = express.Router();
const { crearOrden, obtenerOrdenes, actualizarOrden } = require('../controllers/ordenController');
const validate = require('../middleware/validate');
const { nuevaOrdenSchema } = require('../schemas/ordenSchema');
const { actualizarOrdenSchema } = require('../schemas/actualizarOrdenSchema'); // IMPORTAMOS EL NUEVO ESQUEMA
const { verificarToken, requerirRol } = require('../middleware/auth');

router.use(verificarToken);
router.use(requerirRol(['dueño']));

router.post('/', validate(nuevaOrdenSchema), crearOrden);
router.get('/', obtenerOrdenes);
router.put('/:id', validate(actualizarOrdenSchema), actualizarOrden); // <-- NUEVA RUTA PUT

module.exports = router;
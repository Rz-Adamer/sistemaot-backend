const express = require('express');
const router = express.Router();
const { crearCliente, obtenerClientes, eliminarCliente } = require('../controllers/clienteController');
const validate = require('../middleware/validate');
const { clienteSchema } = require('../schemas/clienteSchema');
const { verificarToken, requerirRol } = require('../middleware/auth');

// Todas las rutas de clientes requieren token válido y rol de 'dueño'
router.use(verificarToken);
router.use(requerirRol(['dueño']));

// Endpoints
router.post('/', validate(clienteSchema), crearCliente);
router.get('/', obtenerClientes); // Soporta query params: ?page=1&limit=5
router.delete('/:id', eliminarCliente);

module.exports = router;
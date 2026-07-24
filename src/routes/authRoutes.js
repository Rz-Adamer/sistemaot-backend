const express = require('express');
const router = express.Router();
const { registrar, obtenerDuenos, login } = require('../controllers/authController');
const validate = require('../middleware/validate');
const { registroSchema, loginSchema } = require('../schemas/authSchema');

// IMPORTAMOS NUESTROS MIDDLEWARES DE SEGURIDAD
const { verificarToken, requerirRol } = require('../middleware/auth');

// AHORA PROTEGEMOS EL REGISTRO: Primero verifica token, luego exige que sea 'admin', luego valida datos con Zod
router.post('/register', verificarToken, requerirRol(['admin']), validate(registroSchema), registrar);
router.get('/owners', verificarToken, requerirRol(['admin']), obtenerDuenos);

// El login lógicamente se queda público para que cualquiera pueda iniciar sesión
router.post('/login', validate(loginSchema), login);

module.exports = router;

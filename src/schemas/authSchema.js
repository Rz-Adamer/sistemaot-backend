const { z } = require('zod');

const registroSchema = z.object({
  email: z.string().email({ message: 'Email inválido' }),
  password: z.string().min(6, { message: 'La contraseña debe tener al menos 6 caracteres' }),
  rol: z.enum(['admin', 'dueño'], { message: 'Rol no válido' }),
  nombre_taller: z.string().optional()
});

const loginSchema = z.object({
  email: z.string().email({ message: 'Email inválido' }),
  password: z.string().min(1, { message: 'La contraseña es requerida' })
});

module.exports = { registroSchema, loginSchema };
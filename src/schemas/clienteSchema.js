const { z } = require('zod');

const clienteSchema = z.object({
  identificacion: z.string().min(8, { message: 'La identificación (DNI/RUC) debe tener al menos 8 caracteres' }),
  nombre: z.string().min(2, { message: 'El nombre es obligatorio y debe ser válido' }),
  telefono: z.string().min(6, { message: 'El teléfono debe tener un formato válido' }).optional().or(z.literal('')),
  correo: z.string().email({ message: 'Formato de correo electrónico inválido' }).optional().or(z.literal('')),
  direccion: z.string().optional().or(z.literal(''))
});

module.exports = { clienteSchema };
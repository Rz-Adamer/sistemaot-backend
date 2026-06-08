const { z } = require('zod');

const tecnicoSchema = z.object({
  nombre: z.string().min(2, { message: 'El nombre del técnico es obligatorio.' }),
  telefono: z.string().min(6, { message: 'El teléfono debe tener un formato válido.' }).optional().or(z.literal(''))
});

module.exports = { tecnicoSchema };
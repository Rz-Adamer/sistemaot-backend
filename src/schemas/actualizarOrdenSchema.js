const { z } = require('zod');

const actualizarOrdenSchema = z.object({
  estado: z.enum(['En revision', 'En reparacion', 'Listo para entregar', 'Entregado'], {
    message: 'Estado de orden no válido.'
  }).optional(),
  mano_obra: z.number().min(0, { message: 'La mano de obra no puede ser negativa.' }).optional(),
  observacion_general: z.string().optional()
});

module.exports = { actualizarOrdenSchema };

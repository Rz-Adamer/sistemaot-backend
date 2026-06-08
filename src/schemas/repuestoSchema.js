const { z } = require('zod');

const repuestoSchema = z.object({
  equipo_orden_id: z.string().uuid({ message: 'ID del equipo inválido.' }),
  nombre_repuesto: z.string().min(2, { message: 'El nombre del repuesto es obligatorio.' }),
  tipo_repuesto: z.string().optional(), // <-- AHORA ZOD LO TOMA EN CUENTA (OPCIONAL)
  costo: z.number().min(0, { message: 'El costo del repuesto no puede ser negativo.' }),
  cantidad: z.number().int().min(1, { message: 'La cantidad debe ser al menos 1.' })
});

module.exports = { repuestoSchema };
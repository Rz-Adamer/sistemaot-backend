const { z } = require('zod');

const actualizarOrdenSchema = z.object({
  estado: z.enum(['En revisión', 'En reparación', 'Listo para entrega', 'Entregado'], {
    message: 'Estado de orden no válido.'
  }),
  precio_total: z.number().min(0, { message: 'El precio total no puede ser negativo.' }).optional(),
  observacion_general: z.string().optional(),
  // Datos opcionales de resolución (se suelen llenar al pasar a reparación o listo)
  tipo_solucion: z.enum([
    'Mantenimiento correctivo',
    'Reparación de impresoras',
    'Recarga y gestión de consumibles',
    'Instalación y configuración',
    'Soporte técnico'
  ]).optional()
});

module.exports = { actualizarOrdenSchema };
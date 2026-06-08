const { z } = require('zod');

// Esquema para validar cada equipo de forma individual dentro de la orden
const equipoSchema = z.object({
  tecnico_id: z.string().uuid({ message: 'ID de técnico inválido' }).optional().nullable(),
  tipo_equipo: z.string().min(1, { message: 'El tipo de equipo es obligatorio (Ej: Impresora)' }),
  marca: z.string().min(1, { message: 'La marca es obligatoria' }),
  modelo: z.string().min(1, { message: 'El modelo es obligatorio' }),
  serie: z.string().optional().or(z.literal('')),
  accesorios_entregados: z.string().optional().or(z.literal('')),
  condiciones_fisicas: z.string().optional().or(z.literal('')),
  motivo_ingreso: z.string().min(1, { message: 'El motivo de ingreso es obligatorio' })
});

// Esquema de la orden completa
const nuevaOrdenSchema = z.object({
  cliente_id: z.string().uuid({ message: 'ID de cliente inválido' }),
  observacion_general: z.string().optional().or(z.literal('')),
  equipos: z.array(equipoSchema).min(1, { message: 'Debe ingresar al menos un equipo en la orden' })
});

module.exports = { nuevaOrdenSchema };
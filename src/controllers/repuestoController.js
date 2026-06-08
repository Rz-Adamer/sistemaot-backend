const supabase = require('../config/supabase');

// 1. AGREGAR REPUESTO A UN EQUIPO (TOMANDO EN CUENTA TIPO_REPUESTO Y CANTIDAD)
const agregarRepuesto = async (req, res) => {
  // Capturamos tipo_repuesto del cuerpo de la petición
  const { equipo_orden_id, nombre_repuesto, tipo_repuesto, costo, cantidad } = req.body; 
  const dueñoId = req.usuarioId;

  try {
    // A) Verificar que el equipo pertenezca a una orden del dueño logueado
    const { data: equipoData, error: equipoError } = await supabase
      .from('equipos_orden')
      .select('orden_id, ordenes_trabajo(dueño_id, precio_total)')
      .eq('id', equipo_orden_id)
      .single();

    if (equipoError || !equipoData || equipoData.ordenes_trabajo.dueño_id !== dueñoId) {
      return res.status(403).json({
        status: 'error',
        message: 'No está autorizado para agregar repuestos a este equipo.'
      });
    }

    const ordenId = equipoData.orden_id;
    const precioActualOrden = equipoData.ordenes_trabajo.precio_total || 0;

    // B) Insertar incluyendo la columna tipo_repuesto y la relación equipo_id
    const { data: repuestoData, error: repuestoError } = await supabase
      .from('repuestos_equipo')
      .insert([{ 
        equipo_id: equipo_orden_id,
        nombre_repuesto, 
        tipo_repuesto: tipo_repuesto || null, 
        precio_unitario: costo,
        cantidad: cantidad 
      }])
      .select()
      .single();

    if (repuestoError) return res.status(400).json({ status: 'error', message: repuestoError.message });

    // C) CALCULAR EL IMPACTO FINANCIERO
    const subtotalRepuesto = costo * cantidad;
    const nuevoPrecioTotal = precioActualOrden + subtotalRepuesto;

    // Actualizamos la cabecera de la orden
    await supabase
      .from('ordenes_trabajo')
      .update({ precio_total: nuevoPrecioTotal })
      .eq('id', ordenId);

    // D) Registrar Log de Auditoría (CON DETECTOR DE ERRORES EXPLÍCITO)
    const { error: errorLog } = await supabase
      .from('auditoria_logs')
      .insert([{
        usuario_id: dueñoId,
        accion: 'CREAR',
        modulo: 'REPUESTOS',
        descripcion: `Se agregó el repuesto (${tipo_repuesto || 'Sin tipo'}) "${nombre_repuesto}" x${cantidad} a la orden #${ordenId}.`
      }]);

    // Si la auditoría falla, rompemos la respuesta aquí para obligar a Postman a mostrar el error de base de datos
    if (errorLog) {
      return res.status(400).json({
        status: 'error',
        message: 'El repuesto se guardó, pero falló el registro en la tabla de auditoría.',
        detalles: errorLog
      });
    }

    // Si todo pasa limpio, responde con éxito
    return res.status(201).json({
      status: 'success',
      message: 'Repuesto agregado con éxito y precio de orden calculado con cantidad.',
      data: repuestoData,
      subtotal_añadido: subtotalRepuesto,
      nuevo_precio_orden: nuevoPrecioTotal
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { agregarRepuesto };
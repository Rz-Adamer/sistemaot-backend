const supabase = require('../config/supabase');

const normalizarEstado = (estado = '') =>
  String(estado).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const agregarRepuesto = async (req, res) => {
  const { equipo_orden_id, nombre_repuesto, tipo_repuesto, costo, cantidad } = req.body;
  const dueñoId = req.usuarioId;

  try {
    const { data: equipo, error: equipoError } = await supabase
      .from('equipos_orden')
      .select('orden_id, ordenes_trabajo(dueño_id, precio_total, estado), repuestos_equipo(precio_unitario, cantidad)')
      .eq('id', equipo_orden_id)
      .single();

    if (equipoError || !equipo || equipo.ordenes_trabajo.dueño_id !== dueñoId) {
      return res.status(403).json({ status: 'error', message: 'No está autorizado para agregar repuestos a este equipo.' });
    }
    if (normalizarEstado(equipo.ordenes_trabajo.estado) !== 'en reparacion') {
      return res.status(400).json({ status: 'error', message: 'Los repuestos solo pueden agregarse cuando la orden está en reparación.' });
    }

    const repuestosPrevios = equipo.repuestos_equipo || [];
    const totalPrevioRepuestos = repuestosPrevios.reduce(
      (total, item) => total + Number(item.precio_unitario || 0) * Number(item.cantidad || 0),
      0
    );
    const manoObra = Math.max(Number(equipo.ordenes_trabajo.precio_total || 0) - totalPrevioRepuestos, 0);

    const { data, error } = await supabase
      .from('repuestos_equipo')
      .insert([{ equipo_id: equipo_orden_id, nombre_repuesto, tipo_repuesto: tipo_repuesto || null, precio_unitario: costo, cantidad }])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    const subtotal = Number(costo) * Number(cantidad);
    const nuevoTotal = Number((manoObra + totalPrevioRepuestos + subtotal).toFixed(2));
    await supabase.from('ordenes_trabajo').update({ precio_total: nuevoTotal }).eq('id', equipo.orden_id).eq('dueño_id', dueñoId);

    await supabase.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
      accion: 'CREAR',
      modulo: 'REPUESTOS',
      descripcion: `Se agregó el repuesto "${nombre_repuesto}" x${cantidad} a la orden #${equipo.orden_id}.`
    }]);

    return res.status(201).json({ status: 'success', message: 'Repuesto agregado correctamente.', data, subtotal_añadido: subtotal, nuevo_precio_orden: nuevoTotal });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { agregarRepuesto };

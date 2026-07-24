const supabase = require('../config/supabase');

const normalizarEstado = (estado = '') =>
  String(estado).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const subtotalRepuesto = (repuesto) =>
  Number(repuesto.precio_unitario || 0) * Number(repuesto.cantidad || 0);

const agregarRepuesto = async (req, res) => {
  const { equipo_orden_id, nombre_repuesto, tipo_repuesto, costo, cantidad } = req.body;
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const { data: equipo, error: equipoError } = await db
      .from('equipos_orden')
      .select('*, ordenes_trabajo(dueno_id:dueño_id, precio_total, estado, equipos_orden(*, repuestos_equipo(precio_unitario, cantidad))), repuestos_equipo(precio_unitario, cantidad)')
      .eq('id', equipo_orden_id)
      .single();

    if (equipoError || !equipo || equipo.ordenes_trabajo.dueno_id !== duenoId) {
      return res.status(403).json({ status: 'error', message: 'No esta autorizado para agregar repuestos a este equipo.' });
    }
    if (normalizarEstado(equipo.ordenes_trabajo.estado) !== 'en reparacion') {
      return res.status(400).json({ status: 'error', message: 'Los repuestos solo pueden agregarse cuando la orden esta en reparacion.' });
    }

    const equiposOrden = equipo.ordenes_trabajo.equipos_orden || [];
    const repuestosPrevios = equiposOrden.flatMap(item => item.repuestos_equipo || []);
    const totalPrevioRepuestos = repuestosPrevios.reduce((total, item) => total + subtotalRepuesto(item), 0);
    const totalServicios = equiposOrden.reduce((total, item) => total + Number(item.costo_solucion || 0), 0);
    const manoObra = totalServicios || Math.max(Number(equipo.ordenes_trabajo.precio_total || 0) - totalPrevioRepuestos, 0);

    const { data, error } = await db
      .from('repuestos_equipo')
      .insert([{ equipo_id: equipo_orden_id, nombre_repuesto, tipo_repuesto: tipo_repuesto || null, precio_unitario: costo, cantidad }])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    const subtotal = Number(costo) * Number(cantidad);
    const nuevoTotal = Number((manoObra + totalPrevioRepuestos + subtotal).toFixed(2));
    await db.from('ordenes_trabajo').update({ precio_total: nuevoTotal }).eq('id', equipo.orden_id).eq('dueño_id', duenoId);

    await db.from('auditoria_logs').insert([{
      usuario_id: duenoId,
      accion: 'CREAR',
      modulo: 'REPUESTOS',
      descripcion: `Se agrego el repuesto "${nombre_repuesto}" x${cantidad} a la orden #${equipo.orden_id}.`
    }]);

    return res.status(201).json({ status: 'success', message: 'Repuesto agregado correctamente.', data, subtotal_anadido: subtotal, nuevo_precio_orden: nuevoTotal });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { agregarRepuesto };

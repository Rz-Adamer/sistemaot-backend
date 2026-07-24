const supabase = require('../config/supabase');

const crearCliente = async (req, res) => {
  const { identificacion, nombre, telefono, correo, direccion } = req.body;
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const { data, error } = await db
      .from('clientes')
      .insert([
        { dueño_id: duenoId, identificacion, nombre, telefono, correo, direccion }
      ])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    await db.from('auditoria_logs').insert([{
      usuario_id: duenoId,
      accion: 'CREAR',
      modulo: 'CLIENTES',
      descripcion: `Se creó el cliente ${nombre} con Identificación: ${identificacion}`
    }]);

    return res.status(201).json({ status: 'success', data });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const obtenerClientes = async (req, res) => {
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const search = String(req.query.search || '').trim().replace(/[%_,]/g, '');
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    let query = db
      .from('clientes')
      .select('*', { count: 'exact' })
      .eq('dueño_id', duenoId)
      .is('deleted_at', null)
      .order('creado_en', { ascending: false });

    if (search) {
      query = query.or(`identificacion.ilike.%${search}%,nombre.ilike.%${search}%,telefono.ilike.%${search}%,correo.ilike.%${search}%,direccion.ilike.%${search}%`);
    }

    const { data, error, count } = await query.range(from, to);

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    return res.status(200).json({
      status: 'success',
      data,
      pagination: {
        totalItems: count,
        currentPage: page,
        totalPages: Math.ceil((count || 0) / limit),
        limit
      }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const eliminarCliente = async (req, res) => {
  const { id } = req.params;
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const { data, error } = await db
      .from('clientes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('dueño_id', duenoId)
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: 'Cliente no encontrado o no autorizado.' });

    await db.from('auditoria_logs').insert([{
      usuario_id: duenoId,
      accion: 'SOFT_DELETE',
      modulo: 'CLIENTES',
      descripcion: `Se eliminó lógicamente al cliente: ${data.nombre}`
    }]);

    return res.status(200).json({
      status: 'success',
      message: 'Cliente eliminado correctamente (Soft Delete).'
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { crearCliente, obtenerClientes, eliminarCliente };

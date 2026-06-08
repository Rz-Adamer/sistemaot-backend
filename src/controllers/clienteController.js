const supabase = require('../config/supabase');

// 1. CREAR CLIENTE
const crearCliente = async (req, res) => {
  const { identificacion, nombre, telefono, correo, direccion } = req.body;
  const dueñoId = req.usuarioId; // Obtenido automáticamente del token JWT por el middleware

  try {
    const { data, error } = await supabase
      .from('clientes')
      .insert([
        { dueño_id: dueñoId, identificacion, nombre, telefono, correo, direccion }
      ])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    // Guardar log de auditoría
    await supabase.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
      accion: 'CREAR',
      modulo: 'CLIENTES',
      descripcion: `Se creó el cliente ${nombre} con Identificación: ${identificacion}`
    }]);

    return res.status(201).json({ status: 'success', data });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. LISTAR CLIENTES (Con Paginación, Filtro de Soft Delete y los más recientes primero)
const obtenerClientes = async (req, res) => {
  const dueñoId = req.usuarioId;
  
  // Parámetros de paginación (por defecto página 1, límite 10)
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    // Consulta a Supabase aplicando filtros críticos:
    // - Que pertenezca al dueño logueado (Aislamiento)
    // - Que deleted_at sea NULL (Filtro Soft Delete)
    // - Ordenado por creado_en DESC (Lo más reciente primero)
    const { data, error, count } = await supabase
      .from('clientes')
      .select('*', { count: 'exact' })
      .eq('dueño_id', dueñoId)
      .is('deleted_at', null)
      .order('creado_en', { ascending: false })
      .range(from, to);

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    return res.status(200).json({
      status: 'success',
      data,
      pagination: {
        totalItems: count,
        currentPage: page,
        totalPages: Math.ceil(count / limit),
        limit
      }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 3. SOFT DELETE (Eliminación Lógica)
const eliminarCliente = async (req, res) => {
  const { id } = req.params;
  const dueñoId = req.usuarioId;

  try {
    // En lugar de un DELETE físico, hacemos un UPDATE del campo deleted_at
    const { data, error } = await supabase
      .from('clientes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('dueño_id', dueñoId) // Seguridad extra: verificar que pertenezca al dueño
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: 'Cliente no encontrado o no autorizado.' });

    // Guardar log de auditoría
    await supabase.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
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
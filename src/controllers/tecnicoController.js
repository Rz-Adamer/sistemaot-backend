const supabase = require('../config/supabase');

// 1. CREAR TÉCNICO
const crearTecnico = async (req, res) => {
  const { nombre, telefono } = req.body;
  const dueñoId = req.usuarioId; // Viene del JWT

  try {
    const { data, error } = await supabase
      .from('tecnicos')
      .insert([{ dueño_id: dueñoId, nombre, telefono }])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    // Guardar log de auditoría
    await supabase.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
      accion: 'CREAR',
      modulo: 'TECNICOS',
      descripcion: `Se registró al técnico: ${nombre}`
    }]);

    return res.status(201).json({ status: 'success', data });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. LISTAR TÉCNICOS (Paginados, activos y más recientes primero)
const obtenerTecnicos = async (req, res) => {
  const dueñoId = req.usuarioId;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    const { data, error, count } = await supabase
      .from('tecnicos')
      .select('*', { count: 'exact' })
      .eq('dueño_id', dueñoId)
      .is('deleted_at', null) // Filtro de Soft Delete
      .order('creado_en', { ascending: false }) // Más recientes primero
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

// 3. SOFT DELETE TÉCNICO
const eliminarTecnico = async (req, res) => {
  const { id } = req.params;
  const dueñoId = req.usuarioId;

  try {
    const { data, error } = await supabase
      .from('tecnicos')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('dueño_id', dueñoId)
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: 'Técnico no encontrado o no autorizado.' });

    // Guardar log de auditoría
    await supabase.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
      accion: 'SOFT_DELETE',
      modulo: 'TECNICOS',
      descripcion: `Se eliminó lógicamente al técnico: ${data.nombre}`
    }]);

    return res.status(200).json({
      status: 'success',
      message: 'Técnico eliminado correctamente (Soft Delete).'
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { crearTecnico, obtenerTecnicos, eliminarTecnico };
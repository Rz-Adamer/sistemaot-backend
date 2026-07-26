const supabase = require('../config/supabase');

const crearTecnico = async (req, res) => {
  const { nombre, telefono } = req.body;
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const { data, error } = await db
      .from('tecnicos')
      .insert([{ dueño_id: duenoId, nombre, telefono }])
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    await db.from('auditoria_logs').insert([{
      usuario_id: duenoId,
      accion: 'CREAR',
      modulo: 'TECNICOS',
      descripcion: `Se registró al técnico: ${nombre}`
    }]);

    return res.status(201).json({ status: 'success', data });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const obtenerTecnicos = async (req, res) => {
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    const { data, error, count } = await db
      .from('tecnicos')
      .select('*', { count: 'exact' })
      .eq('dueño_id', duenoId)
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
        totalPages: Math.ceil((count || 0) / limit),
        limit
      }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const eliminarTecnico = async (req, res) => {
  const { id } = req.params;
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const { data, error } = await db
      .from('tecnicos')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .eq('dueño_id', duenoId)
      .select()
      .single();

    if (error) return res.status(400).json({ status: 'error', message: 'Técnico no encontrado o no autorizado.' });

    await db.from('auditoria_logs').insert([{
      usuario_id: duenoId,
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

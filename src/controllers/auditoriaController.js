const supabase = require('../config/supabase');

// LISTAR LOGS DE AUDITORÍA (SOLO ADMIN - CORREGIDA COLUMNA DE FECHA)
const obtenerLogsAuditoria = async (req, res) => {
  const pagina = parseInt(req.query.page, 10) || 1;
  const limite = parseInt(req.query.limit, 10) || 20;
  
  const desde = (pagina - 1) * limite;
  const hasta = desde + limite - 1;

  try {
    // 1. Traemos los logs ordenando por 'created_at', que es el estándar de Supabase
    const { data: logs, error, count } = await supabase
      .from('auditoria_logs')
      .select('*', { count: 'exact' })
      .order('creado_en', { ascending: false }) // <-- CORREGIDO: de fecha_accion a created_at
      .range(desde, hasta);

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    // 2. Si no hay logs, devolvemos el arreglo vacío de inmediato
    if (!logs || logs.length === 0) {
      return res.status(200).json({
        status: 'success',
        paginacion: { totalRegistros: 0, paginaActual: pagina, totalPaginas: 0, registrosPorPagina: limite },
        data: []
      });
    }

    // 3. Traemos de golpe los datos de los usuarios involucrados en estos logs
    const usuarioIds = [...new Set(logs.map(log => log.usuario_id).filter(Boolean))];
    const { data: usuariosData } = await supabase
      .from('usuarios') 
      .select('id, email, rol') 
      .in('id', usuarioIds);

    // Mapeamos los usuarios a un objeto para buscar rápido en memoria
    const usuariosMap = {};
    if (usuariosData) {
      usuariosData.forEach(user => {
        usuariosMap[user.id] = user;
      });
    }

    // 4. Inyectamos los datos del usuario a cada log
    const logsConUsuario = logs.map(log => ({
      ...log,
      usuario: usuariosMap[log.usuario_id] || { email: 'Desconocido', rol: 'N/A' }
    }));

    return res.status(200).json({
      status: 'success',
      paginacion: {
        totalRegistros: count,
        paginaActual: pagina,
        totalPaginas: Math.ceil(count / limite),
        registrosPorPagina: limite
      },
      data: logsConUsuario
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { obtenerLogsAuditoria };

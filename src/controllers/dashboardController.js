const supabase = require('../config/supabase');

const ESTADO_ALIASES = {
  'en revision': 'En revision',
  'en reparacion': 'En reparacion',
  'listo para entrega': 'Listo para entregar',
  'listo para entregar': 'Listo para entregar',
  entregado: 'Entregado'
};

const normalizarEstado = (estado = '') => {
  const value = String(estado).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return ESTADO_ALIASES[value] || estado;
};

const obtenerEstadisticas = async (req, res) => {
  const dueñoId = req.usuarioId;
  
  // Capturamos año y mes desde la URL (?anio=2026&mes=6)
  const anioFiltro = req.query.anio ? parseInt(req.query.anio, 10) : new Date().getFullYear();
  const mesFiltro = req.query.mes ? parseInt(req.query.mes, 10) : null;

  try {
    // 1. Traer las órdenes del dueño en el año seleccionado
    let query = supabase
      .from('ordenes_trabajo')
      .select('estado, precio_total, fecha_ingreso, fecha_entrega')
      .eq('dueño_id', dueñoId)
      .is('deleted_at', null);

    const fechaInicioAnio = `${anioFiltro}-01-01T00:00:00.000Z`;
    const fechaFinAnio = `${anioFiltro}-12-31T23:59:59.999Z`;
    query = query.gte('fecha_ingreso', fechaInicioAnio).lte('fecha_ingreso', fechaFinAnio);

    const { data: ordenes, error } = await query;

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    // 2. Estructuras para las métricas mensuales (12 meses)
    // Inicializamos contadores en 0 para cada mes
    const creadasPorMes = Array(12).fill(0);
    const entregadasPorMes = Array(12).fill(0);

    let ingresosTotales = 0;
    let ordenesActivas = 0; // Órdenes pendientes que están físicamente en el taller
    
    let conteoEstados = {
      'En revision': 0,
      'En reparacion': 0,
      'Listo para entregar': 0,
      'Entregado': 0
    };

    // 3. Procesar datos en memoria
    ordenes.forEach(orden => {
      const estado = normalizarEstado(orden.estado);
      const fechaIngreso = new Date(orden.fecha_ingreso);
      const mesIngresoIndex = fechaIngreso.getUTCMonth(); // 0 = Ene, 1 = Feb...

      // Conteo de Órdenes Creadas por mes
      creadasPorMes[mesIngresoIndex]++;

      // Conteo de Órdenes Entregadas por mes (basado en la fecha en que se entregó)
      if (estado === 'Entregado' && orden.fecha_entrega) {
        const fechaEntrega = new Date(orden.fecha_entrega);
        // Nos aseguramos que la entrega pertenezca al mismo año que estamos evaluando
        if (fechaEntrega.getFullYear() === anioFiltro) {
          const mesEntregaIndex = fechaEntrega.getUTCMonth();
          entregadasPorMes[mesEntregaIndex]++;
        }
      }

      // Si hay un filtro de mes específico aplicado en la URL, aislamos los KPIs financieros
      if (mesFiltro && (mesIngresoIndex + 1) !== mesFiltro) {
        return;
      }

      // Calcular Ingresos Totales (Órdenes resueltas o entregadas)
      if (estado === 'Listo para entregar' || estado === 'Entregado') {
        ingresosTotales += orden.precio_total || 0;
      }

      // Conteo general de estados
      if (conteoEstados[estado] !== undefined) {
        conteoEstados[estado]++;
      }

      // Calcular cuántas órdenes están ocupando espacio físico en el taller actualmente
      if (estado !== 'Entregado') {
        ordenesActivas++;
      }
    });

    const totalOrdenes = Object.values(conteoEstados).reduce((a, b) => a + b, 0);
    const ticketPromedio = totalOrdenes > 0 ? (ingresosTotales / totalOrdenes) : 0;

    // 4. Estructurar el gráfico de líneas temporales (Creadas vs Entregadas)
    const nombresMeses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    
    const graficoRendimientoMensual = nombresMeses.map((nombre, index) => ({
      mes: nombre,
      numMes: index + 1,
      creadas: creadasPorMes[index],
      entregadas: entregadasPorMes[index]
    }));

    return res.status(200).json({
      status: 'success',
      filtrosAplicados: {
        anio: anioFiltro,
        mes: mesFiltro || 'Todos los meses'
      },
      data: {
        kpis: {
          ingresosTotales: parseFloat(ingresosTotales.toFixed(2)),
          totalOrdenes,
          ordenesActivas, // <-- NUEVO: Ideal para un indicador visual tipo tarjeta de alerta en React
          ticketPromedio: parseFloat(ticketPromedio.toFixed(2))
        },
        graficoEstados: Object.keys(conteoEstados).map(key => ({
          estado: key,
          cantidad: conteoEstados[key]
        })),
        graficoRendimiento: graficoRendimientoMensual // <-- CREADAS VS ENTREGADAS
      }
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { obtenerEstadisticas };

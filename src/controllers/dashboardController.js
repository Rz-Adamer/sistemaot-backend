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

const nombresMeses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const obtenerEstadisticas = async (req, res) => {
  const duenoId = req.usuarioId;
  const db = req.supabase || supabase;
  const anioFiltro = req.query.anio ? parseInt(req.query.anio, 10) : new Date().getFullYear();
  const mesFiltro = req.query.mes ? parseInt(req.query.mes, 10) : null;
  const mesValido = mesFiltro && mesFiltro >= 1 && mesFiltro <= 12;

  try {
    let query = db
      .from('ordenes_trabajo')
      .select('estado, precio_total, fecha_ingreso, fecha_entrega')
      .eq('dueño_id', duenoId)
      .is('deleted_at', null);

    const inicioAnio = new Date(Date.UTC(anioFiltro, 0, 1));
    const finAnio = new Date(Date.UTC(anioFiltro + 1, 0, 1));
    query = query.gte('fecha_ingreso', inicioAnio.toISOString()).lt('fecha_ingreso', finAnio.toISOString());

    const { data: ordenes, error } = await query;
    if (error) return res.status(400).json({ status: 'error', message: error.message });

    const creadasPorMes = Array(12).fill(0);
    const entregadasPorMes = Array(12).fill(0);
    const diasDelMes = mesValido ? new Date(Date.UTC(anioFiltro, mesFiltro, 0)).getUTCDate() : 0;
    const creadasPorDia = mesValido ? Array(diasDelMes).fill(0) : [];
    const entregadasPorDia = mesValido ? Array(diasDelMes).fill(0) : [];

    let ingresosTotales = 0;
    let ordenesActivas = 0;
    const conteoEstados = {
      'En revision': 0,
      'En reparacion': 0,
      'Listo para entregar': 0,
      Entregado: 0
    };

    ordenes.forEach((orden) => {
      const estado = normalizarEstado(orden.estado);
      const fechaIngreso = new Date(orden.fecha_ingreso);
      const mesIngresoIndex = fechaIngreso.getUTCMonth();
      const perteneceAlMes = !mesValido || mesIngresoIndex + 1 === mesFiltro;

      creadasPorMes[mesIngresoIndex] += 1;
      if (mesValido && perteneceAlMes) {
        creadasPorDia[fechaIngreso.getUTCDate() - 1] += 1;
      }

      if (estado === 'Entregado' && orden.fecha_entrega) {
        const fechaEntrega = new Date(orden.fecha_entrega);
        if (fechaEntrega.getUTCFullYear() === anioFiltro) {
          const mesEntregaIndex = fechaEntrega.getUTCMonth();
          entregadasPorMes[mesEntregaIndex] += 1;
          if (mesValido && mesEntregaIndex + 1 === mesFiltro) {
            entregadasPorDia[fechaEntrega.getUTCDate() - 1] += 1;
          }
        }
      }

      if (!perteneceAlMes) return;

      if (estado === 'Listo para entregar' || estado === 'Entregado') {
        ingresosTotales += Number(orden.precio_total || 0);
      }
      if (conteoEstados[estado] !== undefined) {
        conteoEstados[estado] += 1;
      }
      if (estado !== 'Entregado') {
        ordenesActivas += 1;
      }
    });

    const totalOrdenes = Object.values(conteoEstados).reduce((a, b) => a + b, 0);
    const ticketPromedio = totalOrdenes > 0 ? ingresosTotales / totalOrdenes : 0;
    const graficoRendimiento = mesValido
      ? creadasPorDia.map((cantidad, index) => ({
          mes: String(index + 1).padStart(2, '0'),
          creadas: cantidad,
          entregadas: entregadasPorDia[index]
        }))
      : nombresMeses.map((nombre, index) => ({
          mes: nombre,
          numMes: index + 1,
          creadas: creadasPorMes[index],
          entregadas: entregadasPorMes[index]
        }));

    return res.status(200).json({
      status: 'success',
      filtrosAplicados: {
        anio: anioFiltro,
        mes: mesValido ? mesFiltro : null,
        agrupacion: mesValido ? 'diaria' : 'mensual'
      },
      data: {
        kpis: {
          ingresosTotales: parseFloat(ingresosTotales.toFixed(2)),
          totalOrdenes,
          ordenesActivas,
          ticketPromedio: parseFloat(ticketPromedio.toFixed(2))
        },
        graficoEstados: Object.keys(conteoEstados).map((key) => ({
          estado: key,
          cantidad: conteoEstados[key]
        })),
        graficoRendimiento
      }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { obtenerEstadisticas };

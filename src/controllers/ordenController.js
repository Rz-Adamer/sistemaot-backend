const supabase = require('../config/supabase');

// 1. CREAR NUEVA ORDEN (CON MÚLTIPLES EQUIPOS)
const crearOrden = async (req, res) => {
    const { cliente_id, observacion_general, equipos } = req.body;
    const dueñoId = req.usuarioId;

    try {
        // A) Insertar la cabecera de la orden de trabajo
        const { data: ordenData, error: ordenError } = await supabase
            .from('ordenes_trabajo')
            .insert([{ dueño_id: dueñoId, cliente_id, observacion_general, estado: 'En revisión', precio_total: 0.00 }])
            .select()
            .single();

        if (ordenError) return res.status(400).json({ status: 'error', message: ordenError.message });

        const ordenId = ordenData.id;

        // B) Preparar los equipos inyectándoles el orden_id generado
        const equiposParaInsertar = equipos.map(equipo => ({
            orden_id: ordenId,
            tecnico_id: equipo.tecnico_id || null,
            tipo_equipo: equipo.tipo_equipo,
            marca: equipo.marca,
            modelo: equipo.modelo,
            serie: equipo.serie || null,
            accesorios_entregados: equipo.accesorios_entregados || null,
            condiciones_fisicas: equipo.condiciones_fisicas || null,
            motivo_ingreso: equipo.motivo_ingreso
        }));

        // C) Insertar todos los equipos en masa (Bulk Insert)
        const { error: equiposError } = await supabase
            .from('equipos_orden')
            .insert(equiposParaInsertar);

        if (equiposError) {
            return res.status(400).json({ status: 'error', message: `Error al registrar equipos: ${equiposError.message}` });
        }

        // D) Registrar Log de Auditoría
        await supabase.from('auditoria_logs').insert([{
            usuario_id: dueñoId,
            accion: 'CREAR',
            modulo: 'ORDENES',
            descripcion: `Se creó la orden de trabajo #${ordenId} con ${equipos.length} equipo(s).`
        }]);

        return res.status(201).json({
            status: 'success',
            message: 'Orden de trabajo registrada exitosamente',
            orden_id: ordenId
        });

    } catch (error) {
        return res.status(500).json({ status: 'error', message: error.message });
    }
};

// 2. LISTAR ÓRDENES CON FILTROS, BÚSQUEDA Y PAGINACIÓN
const obtenerOrdenes = async (req, res) => {
    const dueñoId = req.usuarioId;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const estadoFiltro = req.query.estado;
    const busqueda = req.query.search;

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    try {
        let query = supabase
            .from('ordenes_trabajo')
            .select('*, clientes(nombre, identificacion), equipos_orden(*)', { count: 'exact' })
            .eq('dueño_id', dueñoId)
            .is('deleted_at', null);

        if (estadoFiltro) {
            query = query.eq('estado', estadoFiltro);
        }

        query = query.order('fecha_ingreso', { ascending: false }).range(from, to);

        const { data, error, count } = await query;

        if (error) return res.status(400).json({ status: 'error', message: error.message });

        let ordenesFiltradas = data;
        if (busqueda) {
            const termino = busqueda.toLowerCase();
            ordenesFiltradas = data.filter(orden => {
                const matchCliente = orden.clientes?.nombre.toLowerCase().includes(termino);
                const matchEquipos = orden.equipos_orden.some(eq =>
                    eq.tipo_equipo.toLowerCase().includes(termino) ||
                    eq.marca.toLowerCase().includes(termino) ||
                    eq.modelo.toLowerCase().includes(termino) ||
                    (eq.serie && eq.serie.toLowerCase().includes(termino))
                );
                return matchCliente || matchEquipos;
            });
        }

        return res.status(200).json({
            status: 'success',
            data: ordenesFiltradas,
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

// 3. ACTUALIZAR ESTADO, PRECIOS Y DETALLES DE LA ORDEN
const actualizarOrden = async (req, res) => {
  const { id } = req.params;

  const {
    estado,
    precio_total,
    observacion_general,
    tipo_solucion
  } = req.body;

  // IMPORTANTE:
  // CAMBIA req.usuarioId SI TU MIDDLEWARE USA OTRO NOMBRE
  const dueñoId = req.usuarioId;

  const ordenIdEntero = parseInt(id, 10);

  // VALIDAR ID
  if (isNaN(ordenIdEntero)) {
    return res.status(400).json({
      status: 'error',
      message: 'ID inválido'
    });
  }

  try {

    // VERIFICAR SI LA ORDEN EXISTE
    const prueba = await supabase
      .from('ordenes_trabajo')
      .select('id, dueño_id')
      .eq('id', ordenIdEntero);

    console.log('ORDEN EN BD:', prueba.data);

    // CAMPOS DINÁMICOS
    const camposAActualizar = {};

    if (estado !== undefined) {
      camposAActualizar.estado = estado;
    }

    if (observacion_general !== undefined) {
      camposAActualizar.observacion_general = observacion_general;
    }

    if (precio_total !== undefined) {
      camposAActualizar.precio_total = precio_total;
    }

    // FECHAS AUTOMÁTICAS
    if (estado === 'Listo para entrega') {
      camposAActualizar.fecha_finalizado = new Date().toISOString();
    }

    if (estado === 'Entregado') {
      camposAActualizar.fecha_entrega = new Date().toISOString();
    }

    // UPDATE
    const {
      data,
      error
    } = await supabase
      .from('ordenes_trabajo')
      .update(camposAActualizar)
      .eq('id', ordenIdEntero)
      .eq('dueño_id', dueñoId)
      .select();

    // ERROR SQL / SUPABASE
    if (error) {
      console.log('ERROR UPDATE:', error);

      return res.status(400).json({
        status: 'error',
        message: error.message,
        details: error
      });
    }

    // NO ENCONTRÓ FILAS
    if (!data || data.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Orden no encontrada o no autorizada.'
      });
    }

    const ordenActualizada = data[0];

    // ACTUALIZAR TIPO SOLUCIÓN
    if (tipo_solucion !== undefined) {

      const { error: solucionError } = await supabase
        .from('equipos_orden')
        .update({
          diagnostico_especifico: tipo_solucion
        })
        .eq('orden_id', ordenIdEntero);

      if (solucionError) {
        console.log('ERROR TIPO SOLUCION:', solucionError);
      }
    }

    // AUDITORÍA
    try {

      await supabase
        .from('auditoria_logs')
        .insert([{
          usuario_id: dueñoId,
          accion: 'EDITAR',
          modulo: 'ORDENES',
          descripcion:
            `Se actualizó la orden #${ordenIdEntero} al estado "${estado}" con costo S/. ${precio_total || 0}`
        }]);

    } catch (auditError) {

      console.log('ERROR AUDITORIA:', auditError.message);

    }

    return res.status(200).json({
      status: 'success',
      message: 'Orden actualizada exitosamente.',
      data: ordenActualizada
    });

  } catch (error) {

    console.log('ERROR GENERAL:', error);

    return res.status(500).json({
      status: 'error',
      message: error.message
    });

  }
};

module.exports = { crearOrden, obtenerOrdenes, actualizarOrden };
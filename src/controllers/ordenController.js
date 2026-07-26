const supabase = require('../config/supabase');

const ESTADOS = ['En revision', 'En reparacion', 'Listo para entregar', 'Entregado'];
const ESTADOS_DB = {
  'En revision': 'En revisión',
  'En reparacion': 'En reparación',
  'Listo para entregar': 'Listo para entrega',
  Entregado: 'Entregado'
};
const ESTADO_ALIASES = {
  'en revision': 'En revision',
  'en reparacion': 'En reparacion',
  'listo para entrega': 'Listo para entregar',
  'listo para entregar': 'Listo para entregar',
  entregado: 'Entregado'
};
const SOLUCION_MARKER = /\n?\[TIPO_SOLUCION:(.*?)\]\s*$/;

const normalizarEstado = (estado = '') => {
  const value = String(estado).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return ESTADO_ALIASES[value] || estado;
};
const estadoParaDb = (estado = '') => ESTADOS_DB[normalizarEstado(estado)] || estado;

const normalizarTexto = (value = '') => {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  return text.toLowerCase() === 'null' ? '' : text;
};
const extraerSolucion = (observacion = '') => normalizarTexto(observacion).match(SOLUCION_MARKER)?.[1] || '';
const limpiarObservacion = (observacion = '') => normalizarTexto(observacion).replace(SOLUCION_MARKER, '').trim();
const limpiarDiagnostico = limpiarObservacion;
const combinarDiagnosticoLegacy = (diagnostico = '', tipoSolucion = '') =>
  `${limpiarDiagnostico(diagnostico)}${tipoSolucion ? `\n[TIPO_SOLUCION:${tipoSolucion}]` : ''}`.trim() || null;
const isMissingColumnError = (error) =>
  error?.code === 'PGRST204' || /tipo_solucion|costo_solucion|schema cache|column/i.test(error?.message || '');
const diagnosticoPersistido = (value = '', esperado = '') =>
  limpiarDiagnostico(value) === normalizarTexto(esperado);
const calcularTotalServicios = (equipos = []) =>
  equipos.reduce((total, equipo) => total + Number(equipo.costo_solucion || 0), 0);
const esErrorPermisoTecnicos = (error) =>
  /permission denied.*tecnicos|tecnicos/i.test(error?.message || '');

const anexarTecnicos = async (ordenes = [], db = supabase) => {
  const lista = Array.isArray(ordenes) ? ordenes : [ordenes];
  const tecnicoIds = [...new Set(lista
    .flatMap(orden => orden.equipos_orden || [])
    .map(equipo => equipo.tecnico_id)
    .filter(Boolean))];

  if (tecnicoIds.length === 0) return ordenes;

  const { data: tecnicos, error } = await db
    .from('tecnicos')
    .select('id, nombre')
    .in('id', tecnicoIds);

  if (error) return ordenes;

  const nombres = Object.fromEntries((tecnicos || []).map(tecnico => [tecnico.id, tecnico.nombre]));
  const conTecnicos = lista.map(orden => ({
    ...orden,
    equipos_orden: (orden.equipos_orden || []).map(equipo => ({
      ...equipo,
      tecnicos: equipo.tecnico_id ? { nombre: nombres[equipo.tecnico_id] || null } : null
    }))
  }));

  return Array.isArray(ordenes) ? conTecnicos : conTecnicos[0];
};

const enriquecerOrden = (orden) => {
  const equipos = (orden.equipos_orden || []).map(equipo => ({
    ...equipo,
    diagnostico_especifico: limpiarDiagnostico(equipo.diagnostico_especifico),
    tipo_solucion: normalizarTexto(equipo.tipo_solucion) || extraerSolucion(equipo.diagnostico_especifico),
    costo_solucion: Number(equipo.costo_solucion || 0)
  }));
  const repuestos = equipos.flatMap(equipo =>
    (equipo.repuestos_equipo || []).map(repuesto => ({
      ...repuesto,
      equipo_id: equipo.id,
      equipo_nombre: `${equipo.tipo_equipo} ${equipo.marca} ${equipo.modelo}`.trim(),
      subtotal: Number(repuesto.precio_unitario || 0) * Number(repuesto.cantidad || 0)
    }))
  );
  const totalRepuestos = repuestos.reduce((total, repuesto) => total + repuesto.subtotal, 0);
  const precioTotal = Number(orden.precio_total || 0);
  const totalServicios = calcularTotalServicios(equipos);

  return {
    ...orden,
    equipos_orden: equipos,
    estado: normalizarEstado(orden.estado),
    observacion_general: limpiarObservacion(orden.observacion_general),
    repuestos,
    total_repuestos: totalRepuestos,
    total_servicios: totalServicios,
    mano_obra: totalServicios || Math.max(precioTotal - totalRepuestos, 0),
    precio_total: precioTotal
  };
};

const consultarOrdenDetalle = async (id, dueñoId, db = supabase) => {
  let { data, error } = await db
    .from('ordenes_trabajo')
    .select('*, clientes(nombre, identificacion, telefono, correo, direccion), equipos_orden(*, tecnicos(nombre), repuestos_equipo(*))')
    .eq('id', id)
    .eq('dueño_id', dueñoId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error && esErrorPermisoTecnicos(error)) {
    const fallback = await db
      .from('ordenes_trabajo')
      .select('*, clientes(nombre, identificacion, telefono, correo, direccion), equipos_orden(*, repuestos_equipo(*))')
      .eq('id', id)
      .eq('dueño_id', dueñoId)
      .is('deleted_at', null)
      .maybeSingle();

    data = fallback.data ? await anexarTecnicos(fallback.data, db) : null;
    error = fallback.error;
  }

  return { data: data ? enriquecerOrden(data) : null, error };
};

const crearOrden = async (req, res) => {
  const { cliente_id, numero_guia, observacion_general, equipos } = req.body;
  const dueñoId = req.usuarioId;
  const db = req.supabase || supabase;

  try {
    const nuevaOrden = {
      dueño_id: dueñoId,
      cliente_id,
      observacion_general,
      estado: estadoParaDb('En revision'),
      precio_total: 0
    };
    const numeroGuia = normalizarTexto(numero_guia);
    if (numeroGuia) nuevaOrden.numero_guia = numeroGuia;

    const { data: ordenData, error: ordenError } = await db
      .from('ordenes_trabajo')
      .insert([nuevaOrden])
      .select()
      .single();

    if (ordenError) return res.status(400).json({ status: 'error', message: ordenError.message });

    const equiposParaInsertar = equipos.map(equipo => ({
      orden_id: ordenData.id,
      tecnico_id: equipo.tecnico_id || null,
      tipo_equipo: equipo.tipo_equipo,
      marca: equipo.marca,
      modelo: equipo.modelo,
      serie: equipo.serie || null,
      accesorios_entregados: equipo.accesorios_entregados || null,
      condiciones_fisicas: equipo.condiciones_fisicas || null,
      motivo_ingreso: equipo.motivo_ingreso
    }));

    const { error: equiposError } = await db.from('equipos_orden').insert(equiposParaInsertar);
    if (equiposError) return res.status(400).json({ status: 'error', message: equiposError.message });

    await db.from('auditoria_logs').insert([{
      usuario_id: dueñoId,
      accion: 'CREAR',
      modulo: 'ORDENES',
      descripcion: `Se creó la orden de trabajo #${ordenData.id} con ${equipos.length} equipo(s).`
    }]);

    return res.status(201).json({ status: 'success', message: 'Orden registrada exitosamente', orden_id: ordenData.id });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const obtenerOrdenes = async (req, res) => {
  const dueñoId = req.usuarioId;
  const db = req.supabase || supabase;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const estadoFiltro = req.query.estado;
  const busqueda = req.query.search?.trim().toLowerCase();
  const yearFiltro = parseInt(req.query.year, 10);
  const monthFiltro = parseInt(req.query.month, 10);
  const monthValido = !Number.isNaN(monthFiltro) && monthFiltro >= 1 && monthFiltro <= 12;

  try {
    let query = db
      .from('ordenes_trabajo')
      .select('*, clientes(nombre, identificacion), equipos_orden(*, tecnicos(nombre))', { count: 'exact' })
      .eq('dueño_id', dueñoId)
      .is('deleted_at', null);

    if (estadoFiltro) {
      const estado = normalizarEstado(estadoFiltro);
      query = query.in('estado', [...new Set([estado, estadoParaDb(estado)])]);
    }

    if (!Number.isNaN(yearFiltro)) {
      const month = monthValido ? monthFiltro : null;
      const start = month ? new Date(Date.UTC(yearFiltro, month - 1, 1)) : new Date(Date.UTC(yearFiltro, 0, 1));
      const end = month ? new Date(Date.UTC(yearFiltro, month, 1)) : new Date(Date.UTC(yearFiltro + 1, 0, 1));
      query = query.gte('fecha_ingreso', start.toISOString()).lt('fecha_ingreso', end.toISOString());
    }

    let { data, error } = await query.order('fecha_ingreso', { ascending: false });
    if (error && esErrorPermisoTecnicos(error)) {
      let fallbackQuery = db
        .from('ordenes_trabajo')
        .select('*, clientes(nombre, identificacion), equipos_orden(*)', { count: 'exact' })
        .eq('dueño_id', dueñoId)
        .is('deleted_at', null);

      if (estadoFiltro) {
        const estado = normalizarEstado(estadoFiltro);
        fallbackQuery = fallbackQuery.in('estado', [...new Set([estado, estadoParaDb(estado)])]);
      }

      if (!Number.isNaN(yearFiltro)) {
        const month = monthValido ? monthFiltro : null;
        const start = month ? new Date(Date.UTC(yearFiltro, month - 1, 1)) : new Date(Date.UTC(yearFiltro, 0, 1));
        const end = month ? new Date(Date.UTC(yearFiltro, month, 1)) : new Date(Date.UTC(yearFiltro + 1, 0, 1));
        fallbackQuery = fallbackQuery.gte('fecha_ingreso', start.toISOString()).lt('fecha_ingreso', end.toISOString());
      }

      const fallback = await fallbackQuery.order('fecha_ingreso', { ascending: false });
      data = fallback.data ? await anexarTecnicos(fallback.data, db) : null;
      error = fallback.error;
    }
    if (error) return res.status(400).json({ status: 'error', message: error.message });

    const filtradasPorFecha = Number.isNaN(yearFiltro) && monthValido
      ? data.filter(orden => new Date(orden.fecha_ingreso).getUTCMonth() + 1 === monthFiltro)
      : data;

    const filtradas = busqueda
      ? filtradasPorFecha.filter(orden => {
          const cliente = `${orden.clientes?.nombre || ''} ${orden.clientes?.identificacion || ''}`.toLowerCase();
          return cliente.includes(busqueda) || (orden.equipos_orden || []).some(equipo =>
            [equipo.tipo_equipo, equipo.marca, equipo.modelo, equipo.serie].some(value =>
              String(value || '').toLowerCase().includes(busqueda)
            )
          );
        })
      : filtradasPorFecha;

    const from = (page - 1) * limit;
    const paginadas = filtradas.slice(from, from + limit).map(orden => enriquecerOrden(orden));

    return res.status(200).json({
      status: 'success',
      data: paginadas,
      pagination: { totalItems: filtradas.length, currentPage: page, totalPages: Math.ceil(filtradas.length / limit), limit }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const obtenerOrdenPorId = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const db = req.supabase || supabase;
  if (Number.isNaN(id)) return res.status(400).json({ status: 'error', message: 'ID inválido.' });

  try {
    const { data, error } = await consultarOrdenDetalle(id, req.usuarioId, db);
    if (error || !data) return res.status(404).json({ status: 'error', message: 'Orden no encontrada.' });

    const { data: historial } = await db
      .from('auditoria_logs')
      .select('id, accion, modulo, descripcion, creado_en')
      .eq('usuario_id', req.usuarioId)
      .ilike('descripcion', `%#${id}%`)
      .order('creado_en', { ascending: false });

    return res.status(200).json({ status: 'success', data: { ...data, historial: historial || [] } });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const actualizarOrden = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const db = req.supabase || supabase;
  if (Number.isNaN(id)) return res.status(400).json({ status: 'error', message: 'ID inválido.' });

  try {
    const { data: actual, error: detalleError } = await consultarOrdenDetalle(id, req.usuarioId, db);
    if (detalleError || !actual) return res.status(404).json({ status: 'error', message: 'Orden no encontrada.' });
    if (actual.estado === 'Entregado') return res.status(400).json({ status: 'error', message: 'Una orden entregada ya no puede modificarse.' });

    const estado = normalizarEstado(req.body.estado || actual.estado);
    const observacion = req.body.observacion_general ?? actual.observacion_general;
    const manoObra = req.body.mano_obra !== undefined ? Number(req.body.mano_obra) : actual.mano_obra;
    const diagnosticosCompletos = actual.equipos_orden.length > 0 && actual.equipos_orden.every(equipo => equipo.diagnostico_especifico?.trim());
    const solucionesCompletas = actual.equipos_orden.length > 0 && actual.equipos_orden.every(equipo => equipo.tipo_solucion?.trim());

    if (!ESTADOS.includes(estado)) return res.status(400).json({ status: 'error', message: 'Estado no válido.' });
    if (manoObra < 0) return res.status(400).json({ status: 'error', message: 'La mano de obra no puede ser negativa.' });
    if (req.body.mano_obra !== undefined && actual.estado !== 'En reparacion' && manoObra !== actual.mano_obra) {
      return res.status(400).json({ status: 'error', message: 'La mano de obra solo puede modificarse cuando la orden está en reparación.' });
    }
    if (['Listo para entregar', 'Entregado'].includes(estado) && !diagnosticosCompletos) {
      return res.status(400).json({ status: 'error', message: 'Todos los equipos deben tener diagnóstico.' });
    }
    if (['Listo para entregar', 'Entregado'].includes(estado) && !solucionesCompletas) {
      return res.status(400).json({ status: 'error', message: 'Todos los equipos deben tener tipo de solución.' });
    }

    const precioTotal = Number((manoObra + actual.total_repuestos).toFixed(2));
    if (estado === 'Entregado' && precioTotal <= 0) {
      return res.status(400).json({ status: 'error', message: 'No se puede entregar una orden con total 0.' });
    }

    const campos = {
      estado: estadoParaDb(estado),
      observacion_general: observacion,
      precio_total: precioTotal
    };
    if (estado === 'Listo para entregar') campos.fecha_finalizado = new Date().toISOString();
    if (estado === 'Entregado') campos.fecha_entrega = new Date().toISOString();

    const { error } = await db
      .from('ordenes_trabajo')
      .update(campos)
      .eq('id', id)
      .eq('dueño_id', req.usuarioId);

    if (error) return res.status(400).json({ status: 'error', message: error.message });

    await db.from('auditoria_logs').insert([{
      usuario_id: req.usuarioId,
      accion: estado === 'Entregado' ? 'ENTREGAR' : 'EDITAR',
      modulo: 'ORDENES',
      descripcion: `Se actualizó la orden #${id} al estado "${estado}" con total S/. ${precioTotal}.`
    }]);

    const { data: ordenActualizada } = await consultarOrdenDetalle(id, req.usuarioId, db);
    return res.status(200).json({ status: 'success', message: 'Orden actualizada exitosamente.', data: ordenActualizada });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

const actualizarEquipoOrden = async (req, res) => {
  const ordenId = parseInt(req.params.id, 10);
  const equipoId = req.params.equipoId;
  const db = req.supabase || supabase;

  try {
    const { data: orden, error: ordenError } = await consultarOrdenDetalle(ordenId, req.usuarioId, db);
    if (ordenError || !orden) return res.status(404).json({ status: 'error', message: 'Orden no encontrada.' });
    if (orden.estado === 'Entregado') return res.status(400).json({ status: 'error', message: 'Una orden entregada ya no puede modificarse.' });
    if (!orden.equipos_orden.some(equipo => String(equipo.id) === String(equipoId))) {
      return res.status(404).json({ status: 'error', message: 'Equipo no encontrado en esta orden.' });
    }

    const campos = {};
    if (req.body.tecnico_id !== undefined) campos.tecnico_id = req.body.tecnico_id || null;
    const equipoActualizado = orden.equipos_orden.find(equipo => String(equipo.id) === String(equipoId));
    const diagnostico = req.body.diagnostico_especifico !== undefined
      ? normalizarTexto(req.body.diagnostico_especifico)
      : normalizarTexto(equipoActualizado.diagnostico_especifico);
    const tipoSolucion = req.body.tipo_solucion !== undefined
      ? normalizarTexto(req.body.tipo_solucion)
      : normalizarTexto(equipoActualizado.tipo_solucion);
    if (req.body.diagnostico_especifico !== undefined) campos.diagnostico_especifico = diagnostico || null;
    if (req.body.tipo_solucion !== undefined) campos.tipo_solucion = tipoSolucion || null;
    if (req.body.costo_solucion !== undefined) {
      const costoSolucion = Number(req.body.costo_solucion);
      if (Number.isNaN(costoSolucion) || costoSolucion < 0) {
        return res.status(400).json({ status: 'error', message: 'El costo de solución no puede ser negativo.' });
      }
      campos.costo_solucion = costoSolucion;
    }
    if (!Object.keys(campos).length) return res.status(400).json({ status: 'error', message: 'No hay cambios para guardar.' });

    const guardarEquipo = (payload, filtrarPorOrden = true) => {
      let query = db.from('equipos_orden').update(payload).eq('id', equipoId);
      if (filtrarPorOrden) query = query.eq('orden_id', ordenId);
      return query;
    };

    let camposGuardado = { ...campos };
    let { error } = await guardarEquipo(camposGuardado);
    if (error && isMissingColumnError(error) && (campos.tipo_solucion !== undefined || campos.costo_solucion !== undefined)) {
      camposGuardado = {
        ...campos,
        diagnostico_especifico: combinarDiagnosticoLegacy(diagnostico, tipoSolucion)
      };
      delete camposGuardado.tipo_solucion;
      delete camposGuardado.costo_solucion;
      const fallback = await guardarEquipo(camposGuardado);
      error = fallback.error;
    }
    if (error) return res.status(400).json({ status: 'error', message: error.message });

    const { data: equipoVerificado, error: verificarError } = await db
      .from('equipos_orden')
      .select('id, tecnico_id, diagnostico_especifico')
      .eq('id', equipoId)
      .maybeSingle();
    if (verificarError) return res.status(400).json({ status: 'error', message: verificarError.message });

    if (req.body.diagnostico_especifico !== undefined && !diagnosticoPersistido(equipoVerificado?.diagnostico_especifico, diagnostico)) {
      const reintento = await guardarEquipo(camposGuardado, false);
      if (reintento.error) return res.status(400).json({ status: 'error', message: reintento.error.message });

      const { data: equipoReverificado, error: reverificarError } = await db
        .from('equipos_orden')
        .select('id, tecnico_id, diagnostico_especifico')
        .eq('id', equipoId)
        .maybeSingle();
      if (reverificarError) return res.status(400).json({ status: 'error', message: reverificarError.message });
      if (!diagnosticoPersistido(equipoReverificado?.diagnostico_especifico, diagnostico)) {
        return res.status(400).json({ status: 'error', message: 'Supabase no confirmó el guardado del diagnóstico.' });
      }
    }

    await db.from('auditoria_logs').insert([{
      usuario_id: req.usuarioId,
      accion: 'EDITAR',
      modulo: 'ORDENES',
      descripcion: `Se actualizó el diagnóstico o técnico de un equipo de la orden #${ordenId}.`
    }]);

    return res.status(200).json({
      status: 'success',
      message: 'Equipo actualizado correctamente.',
      data: { ...equipoActualizado, ...campos, diagnostico_especifico: diagnostico, tipo_solucion: tipoSolucion }
    });
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { crearOrden, obtenerOrdenes, obtenerOrdenPorId, actualizarOrden, actualizarEquipoOrden };

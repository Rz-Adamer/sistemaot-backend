const { createClient } = require('@supabase/supabase-js');
const supabase = require('../config/supabase');

const crearClienteAuthTemporal = () =>
  createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false
    }
  });

// 1. REGISTRO (Solo lo debería poder usar el Admin para crear Dueños)
const registrar = async (req, res) => {
  const { email, password, rol, nombre_taller } = req.body;
  const authClient = crearClienteAuthTemporal();

  try {
    // A) Crear usuario en Supabase Auth
    const { data: authData, error: authError } = await authClient.auth.signUp({
      email,
      password,
    });

    if (authError) return res.status(400).json({ status: 'error', message: authError.message });

    const userUUID = authData.user?.id;

    if (!userUUID) {
      return res.status(500).json({ status: 'error', message: 'No se pudo generar el UUID del usuario.' });
    }

    // B) Insertar en nuestra tabla public.usuarios con su rol respectivo
    const { error: dbError } = await supabase
      .from('usuarios')
      .insert([{ id: userUUID, email, rol, nombre_taller }]);

    if (dbError) return res.status(400).json({ status: 'error', message: dbError.message });

    // C) LOG DE AUDITORÍA (Opcional por ahora, registrar que el Admin creó un usuario)
    // Nota: El usuario_id de quien ejecuta la acción vendrá del token JWT en el futuro.
    const { error: auditError } = await supabase.from('auditoria_logs').insert([{
      usuario_id: req.usuarioId,
      accion: 'CREAR',
      modulo: 'AUTH',
      descripcion: `Se creó exitosamente el usuario dueño con correo ${email}`
    }]);

    if (auditError) {
      return res.status(400).json({
        status: 'error',
        message: auditError.message
      });
    }

    return res.status(201).json({
      status: 'success',
      message: 'Usuario registrado exitosamente en Auth y Base de Datos.'
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. LISTAR DUEÑOS (SOLO ADMIN)
const obtenerDuenos = async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    const { data, error, count } = await supabase
      .from('usuarios')
      .select('id, email, rol, nombre_taller', { count: 'exact' })
      .eq('rol', 'dueño')
      .order('nombre_taller', { ascending: true })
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

// 3. INICIO DE SESIÓN (LOGIN)
const login = async (req, res) => {
  const { email, password } = req.body;

  try {
    // A) Autenticar en Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) return res.status(401).json({ status: 'error', message: 'Credenciales inválidas.' });

    // B) Traer el rol del usuario desde nuestra tabla pública
    const { data: userData, error: userError } = await supabase
      .from('usuarios')
      .select('rol, nombre_taller')
      .eq('id', authData.user.id)
      .single();

    if (userError) return res.status(400).json({ status: 'error', message: userError.message });

    // C) Guardar log de inicio de sesión exitoso
    await supabase.from('auditoria_logs').insert([{
      usuario_id: authData.user.id,
      accion: 'LOGIN',
      modulo: 'AUTH',
      descripcion: `El usuario ${email} inició sesión en el sistema.`
    }]);

    // Retornamos el token JWT (access_token) y los datos del usuario al frontend
    return res.status(200).json({
      status: 'success',
      token: authData.session.access_token,
      usuario: {
        id: authData.user.id,
        email: authData.user.email,
        rol: userData.rol,
        nombre_taller: userData.nombre_taller
      }
    });

  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { registrar, obtenerDuenos, login };

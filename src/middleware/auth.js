const supabase = require('../config/supabase');

// 1. Middleware para verificar si el usuario está autenticado mediante JWT
const verificarToken = async (req, res, next) => {
  // El token normalmente viaja en el Header 'Authorization' como: "Bearer TOKEN_AQUÍ"
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'error',
      message: 'Acceso denegado. No se proporcionó un token válido.'
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Le pedimos a Supabase Auth que valide si el token es real y no ha expirado
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        status: 'error',
        message: 'Token inválido o expirado.'
      });
    }

    // Si el token es válido, inyectamos los datos del usuario dentro del objeto 'req'
    // para que cualquier controlador posterior sepa quién está haciendo la operación.
    req.usuarioId = user.id;
    req.usuarioEmail = user.email;
    req.supabase = supabase.createForToken(token);

    next(); // Validado con éxito, pasa al siguiente componente (o controlador)
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. Middleware para restringir accesos según el rol del usuario en la base de datos
const requerirRol = (rolesPermitidos) => async (req, res, next) => {
  try {
    // Buscamos el rol real en nuestra tabla espejo 'usuarios' usando el req.usuarioId del paso anterior
    const { data: userDb, error } = await (req.supabase || supabase)
      .from('usuarios')
      .select('rol')
      .eq('id', req.usuarioId)
      .single();

    if (error || !userDb) {
      return res.status(403).json({
        status: 'error',
        message: 'No se encontraron privilegios para este usuario.'
      });
    }

    // Verificamos si el rol del usuario está dentro de la lista de roles permitidos para la ruta
    if (!rolesPermitidos.includes(userDb.rol)) {
      return res.status(403).json({
        status: 'error',
        message: `Acceso prohibido. Se requiere uno de los siguientes roles: [${rolesPermitidos.join(', ')}]`
      });
    }

    // Guardamos el rol en el req por si los controladores lo necesitan
    req.usuarioRol = userDb.rol;

    next(); // Rol autorizado, continúa
  } catch (error) {
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = { verificarToken, requerirRol };

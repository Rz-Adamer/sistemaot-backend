const validate = (schema) => (req, res, next) => {
  try {
    // Intentamos validar lo que viene en el cuerpo de la petición
    schema.parse(req.body);
    next();
  } catch (error) {
    // Si el error viene de Zod, tendrá la propiedad 'errors'
    if (error.errors) {
      return res.status(400).json({
        status: 'error',
        message: 'Error de validación en los datos enviados.',
        errors: error.errors.map(err => ({ field: err.path[0], message: err.message }))
      });
    }
    
    // Si es cualquier otro tipo de error inesperado
    return res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
};

module.exports = validate;
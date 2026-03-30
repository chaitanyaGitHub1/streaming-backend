const jwt = require('jsonwebtoken');

/**
 * Apollo context function — extracts JWT from Authorization header.
 * Returns decoded user payload on success, or empty object for unauthenticated requests.
 */
module.exports = ({ req }) => {
  const authHeader = req?.headers?.authorization;
  if (!authHeader) return {};

  const token = authHeader.split('Bearer ')[1];
  if (!token) return {};

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    return { user };
  } catch (err) {
    return {}; // Invalid/expired token → unauthenticated context
  }
};

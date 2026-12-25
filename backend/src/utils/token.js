const jwt = require('jsonwebtoken');

/**
 * `expiresIn` overrides the session default, for tokens that are not
 * sessions — a link to one document should outlive the click and no more.
 */
const signToken = (payload, expiresIn) =>
  jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || '7d',
  });

const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET);

module.exports = { signToken, verifyToken };

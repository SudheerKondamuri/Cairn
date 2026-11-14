const session = require("express-session");

function createSessionMiddleware() {
  return session({
    name: "cairn.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: true,
      httpOnly: true,
      sameSite: "strict",
    },
  });
}

module.exports = { createSessionMiddleware };


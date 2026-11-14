const session = require("express-session");

function makeSession(baseCookie) {
  return session({
    name: "cairn.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      ...baseCookie,
    },
  });
}

module.exports = { makeSession };


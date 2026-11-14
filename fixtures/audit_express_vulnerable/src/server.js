const express = require("express");
const session = require("express-session");

const app = express();
app.use(
  session({
    name: "cairn.sid",
    secret: process.env.SESSION_SECRET || "fixture-only",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false,
      httpOnly: false,
      sameSite: "lax",
    },
  }),
);

module.exports = app;


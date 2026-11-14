import session from "express-session";

export function configureAdminSession(app: { use: (mw: unknown) => void }) {
  app.use(
    session({
      name: "admin.sid",
      secret: "fixture-ts-placeholder",
      resave: false,
      saveUninitialized: false,
      cookie: {
        secure: false,
        httpOnly: true,
      },
    }),
  );
}


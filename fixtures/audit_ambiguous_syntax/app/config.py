"""Dynamic environment expression cannot be settled statically by AST check alone."""
import os

SESSION_COOKIE_SECURE = os.getenv("SECURE_COOKIES", "true").lower() == "true"


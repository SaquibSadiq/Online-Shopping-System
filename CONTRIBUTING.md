# Contributing

Thank you for checking out **Online Shopping Management System**!

Contributions, bug fixes, documentation improvements, and additional database/backend ports are welcome.

## How to Contribute

1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/your-change`).
3. Make your changes and test against **Oracle 11g XE** and/or **MySQL (InnoDB)**.
4. Ensure no personal credentials, `.env` files, or local paths are committed.
5. Open a Pull Request describing what you changed and how you tested it.

## Ideas for Contributions

- Add an admin login / role-based access check (`is_admin`) on `/api/admin/*`
- Add password hashing (`password_hash` / `password_verify` in PHP)
- Port the backend to Java, C#/.NET, or PostgreSQL
- Add automated unit/integration test scripts

import express from "express";
import { createUsersRouter } from "./routes/users.routes";
import { UsersService } from "./users.service";
import { InMemoryUsersRepository } from "./users.repository";

const app = express();
const usersRouter = createUsersRouter(new UsersService(new InMemoryUsersRepository()));

app.use(express.json());
app.use("/api/users", usersRouter);

app.get("/health", (req, res) => {
    res.json({ status: "ok", uptime: process.uptime() });
});

app.listen(3000);

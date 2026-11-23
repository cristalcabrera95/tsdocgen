import { Request, Response, Router } from "express";
import { ApiError, CreateUserDto, UpdateUserDto, User } from "../models";
import { UserNotFoundError, UsersService } from "../users.service";

function requireApiKey(req: Request, res: Response, next: () => void) {
    if (req.get("X-API-Key") !== process.env.API_KEY) {
        res.status(401).json({ message: "Invalid API key", code: "UNAUTHORIZED" });
        return;
    }
    next();
}

export function createUsersRouter(service: UsersService) {
    const router = Router();

    router.get("/", async (req, res) => {
        const { page = "1", limit = "20" } = req.query;
        res.json(await service.list(Number(page), Number(limit)));
    });

    router.get("/:id", async (req: Request<{ id: string }>, res: Response<User | ApiError>) => {
        try {
            res.json(await service.getById(Number(req.params.id)));
        } catch (err) {
            if (err instanceof UserNotFoundError) {
                res.status(404).json({ message: "User not found", code: "USER_NOT_FOUND" });
                return;
            }
            throw err;
        }
    });

    router.post("/", requireApiKey, async (req: Request<{}, User, CreateUserDto>, res) => {
        const user = await service.create(req.body);
        res.status(201).json(user);
    });

    router.patch("/:id", updateUser(service));

    router.delete("/:id", requireApiKey, async (req, res) => {
        await service.remove(Number(req.params.id));
        res.sendStatus(204);
    });

    return router;
}

function updateUser(service: UsersService) {
    return async (req: Request<{ id: string }, User, UpdateUserDto>, res: Response<User>) => {
        res.json(await service.update(Number(req.params.id), req.body));
    };
}

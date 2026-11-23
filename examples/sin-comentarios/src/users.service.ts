import { CreateUserDto, Paginated, Role, UpdateUserDto, User, UsersRepository } from "./models";
import { hashPassword, normalizeEmail } from "./utils/strings";

export class UserNotFoundError extends Error {
    constructor(readonly userId: number) {
        super(`User ${userId} not found`);
    }
}

export class UsersService {
    constructor(private readonly repo: UsersRepository) {}

    list(page = 1, limit = 20): Promise<Paginated<User>> {
        return this.repo.findAll(page, limit);
    }

    async getById(id: number): Promise<User> {
        const user = await this.repo.findById(id);
        if (!user) throw new UserNotFoundError(id);
        return user;
    }

    async create(dto: CreateUserDto): Promise<User> {
        const email = normalizeEmail(dto.email);
        if (await this.repo.findByEmail(email)) throw new Error("Email already registered");
        await hashPassword(dto.password);
        return this.repo.save({
            id: Date.now(),
            email,
            fullName: dto.fullName,
            role: dto.role ?? Role.Viewer,
            createdAt: new Date(),
        });
    }

    async update(id: number, dto: UpdateUserDto): Promise<User> {
        const user = await this.getById(id);
        return this.repo.save({ ...user, ...dto });
    }

    async remove(id: number): Promise<void> {
        await this.getById(id);
        await this.repo.delete(id);
    }

    isAdmin(user: User): boolean {
        return user.role === Role.Admin;
    }
}

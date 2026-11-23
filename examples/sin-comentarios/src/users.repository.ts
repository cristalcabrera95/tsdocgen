import { Paginated, User, UsersRepository } from "./models";

export class InMemoryUsersRepository implements UsersRepository {
    private readonly users = new Map<number, User>();

    async findAll(page: number, limit: number): Promise<Paginated<User>> {
        const all = [...this.users.values()];
        return { items: all.slice((page - 1) * limit, page * limit), total: all.length, page, limit };
    }

    async findById(id: number) {
        return this.users.get(id);
    }

    async findByEmail(email: string) {
        return [...this.users.values()].find((u) => u.email === email);
    }

    async save(user: User) {
        this.users.set(user.id, user);
        return user;
    }

    async delete(id: number) {
        return this.users.delete(id);
    }
}

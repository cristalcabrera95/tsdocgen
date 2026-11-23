export enum Role {
    Admin = "admin",
    Editor = "editor",
    Viewer = "viewer",
}

export interface Address {
    street: string;
    city: string;
    zipCode: string;
    country: string;
}

export interface User {
    id: number;
    email: string;
    fullName: string;
    role: Role;
    address?: Address;
    createdAt: Date;
}

export interface CreateUserDto {
    email: string;
    fullName: string;
    password: string;
    role?: Role;
}

export type UpdateUserDto = Partial<Omit<CreateUserDto, "password">>;

export interface Paginated<T> {
    items: T[];
    total: number;
    page: number;
    limit: number;
}

export interface ApiError {
    message: string;
    code: string;
}

export interface UsersRepository {
    findAll(page: number, limit: number): Promise<Paginated<User>>;
    findById(id: number): Promise<User | undefined>;
    findByEmail(email: string): Promise<User | undefined>;
    save(user: User): Promise<User>;
    delete(id: number): Promise<boolean>;
}

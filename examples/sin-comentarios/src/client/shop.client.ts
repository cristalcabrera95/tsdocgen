import axios from "axios";
import type { Order } from "../orders/orders.controller";
import type { CreateUserDto, Paginated, User } from "../models";

export const API_BASE_URL = "https://api.mitienda.mx/v1";

export class ShopApiClient {
    private readonly http = axios.create({ baseURL: API_BASE_URL });

    constructor(private readonly token: string) {}

    async getUsers(page = 1): Promise<Paginated<User>> {
        const { data } = await this.http.get<Paginated<User>>("/api/users", { params: { page, limit: 20 } });
        return data;
    }

    async getUser(id: number): Promise<User> {
        const { data } = await this.http.get<User>(`/api/users/${id}`);
        return data;
    }

    async registerUser(dto: CreateUserDto): Promise<User> {
        const { data } = await this.http.post<User>("/api/users", dto, {
            headers: { Authorization: `Bearer ${this.token}` },
        });
        return data;
    }

    async getCustomerOrders(customerId: number): Promise<Order[]> {
        const res = await fetch(`${API_BASE_URL}/customers/${customerId}/orders`);
        return res.json();
    }
}

export async function loadDashboard(client: ShopApiClient, userId: number) {
    const [user, orders] = await Promise.all([client.getUser(userId), client.getCustomerOrders(userId)]);
    return { user, orders, totalSpent: orders.reduce((s, o) => s + o.total, 0) };
}

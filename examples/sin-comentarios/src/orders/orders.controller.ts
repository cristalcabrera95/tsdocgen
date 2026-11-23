import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth } from "@nestjs/swagger";
import { Public } from "../auth/public.decorator";

export enum OrderStatus {
    Pending = "pending",
    Paid = "paid",
    Shipped = "shipped",
    Cancelled = "cancelled",
}

export interface OrderItem {
    sku: string;
    quantity: number;
    price: number;
}

export interface Order {
    id: string;
    customerId: number;
    status: OrderStatus;
    items: OrderItem[];
    total: number;
    createdAt: Date;
}

export class CreateOrderDto {
    customerId!: number;
    items!: OrderItem[];
    couponCode?: string;
}

export class ListOrdersQuery {
    status?: OrderStatus;
    customerId?: number;
    page?: number;
}

@ApiBearerAuth()
@Controller("orders")
export class OrdersController {
    private readonly orders: Order[] = [];

    @Public()
    @Get()
    findAll(@Query() query: ListOrdersQuery): Order[] {
        return this.orders.filter((o) => !query.status || o.status === query.status);
    }

    @Get(":id")
    async findOne(@Param("id") id: string): Promise<Order | undefined> {
        return this.orders.find((o) => o.id === id);
    }

    @Post()
    create(@Body() dto: CreateOrderDto): Order {
        const order: Order = {
            id: crypto.randomUUID(),
            customerId: dto.customerId,
            status: OrderStatus.Pending,
            items: dto.items,
            total: calculateTotal(dto.items),
            createdAt: new Date(),
        };
        this.orders.push(order);
        return order;
    }

    @Delete(":id")
    @HttpCode(204)
    cancel(@Param("id") id: string): void {
        const order = this.orders.find((o) => o.id === id);
        if (order) order.status = OrderStatus.Cancelled;
    }
}

export function calculateTotal(items: OrderItem[], taxRate = 0.16): number {
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    return Math.round(subtotal * (1 + taxRate) * 100) / 100;
}

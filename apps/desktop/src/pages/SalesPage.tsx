import { useState, useMemo } from "react";
import {
    Receipt,
    DollarSign,
    Banknote,
    CreditCard,
    Wallet,
    Calendar,
    Eye,
    Printer,
    Clock,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import {
    Modal,
    ModalContent,
    ModalHeader,
    ModalTitle,
    ModalBody,
    ModalFooter,
    ModalClose,
} from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/export";

type SaleItem = {
    name: string;
    qty: number;
    price: number;
};

type Payment = {
    method: "efectivo" | "transferencia";
    amount: number;
};

type Sale = {
    id: string;
    date: string;
    time: string;
    paymentType: "efectivo" | "transferencia" | "mixto";
    payments: Payment[];
    cashier: string;
    total: number;
    items: SaleItem[];
};

const MOCK_SALES: Sale[] = [
    {
        id: "SO-1001",
        date: "2024-12-29",
        time: "14:32",
        paymentType: "efectivo",
        payments: [{ method: "efectivo", amount: 58.00 }],
        cashier: "María",
        total: 58.00,
        items: [
            { name: "Spaceman 18K Watermelon", qty: 2, price: 28.00 },
            { name: "USB-C Cable", qty: 1, price: 2.00 },
        ],
    },
    {
        id: "SO-1002",
        date: "2024-12-29",
        time: "12:15",
        paymentType: "transferencia",
        payments: [{ method: "transferencia", amount: 23.50 }],
        cashier: "Carlos",
        total: 23.50,
        items: [{ name: "Elf Bar BC5000 Mint", qty: 1, price: 23.50 }],
    },
    {
        id: "SO-1003",
        date: "2024-12-28",
        time: "09:45",
        paymentType: "mixto",
        payments: [
            { method: "efectivo", amount: 50.00 },
            { method: "transferencia", amount: 42.10 },
        ],
        cashier: "María",
        total: 92.10,
        items: [
            { name: "Lost Mary MO5000", qty: 2, price: 25.00 },
            { name: "Fummo King Grape Ice", qty: 1, price: 30.00 },
            { name: "SMOK Coil 0.4Ω", qty: 1, price: 12.10 },
        ],
    },
    {
        id: "SO-1004",
        date: "2024-12-27",
        time: "16:20",
        paymentType: "efectivo",
        payments: [{ method: "efectivo", amount: 45.00 }],
        cashier: "Ana",
        total: 45.00,
        items: [{ name: "RAZ TN9000 Blue Razz", qty: 2, price: 22.50 }],
    },
    {
        id: "SO-1005",
        date: "2024-12-29",
        time: "15:10",
        paymentType: "transferencia",
        payments: [{ method: "transferencia", amount: 30.00 }],
        cashier: "Carlos",
        total: 30.00,
        items: [{ name: "Fummo King Grape Ice", qty: 1, price: 30.00 }],
    },
    {
        id: "SO-1006",
        date: "2024-12-29",
        time: "11:30",
        paymentType: "mixto",
        payments: [
            { method: "efectivo", amount: 20.00 },
            { method: "transferencia", amount: 36.00 },
        ],
        cashier: "María",
        total: 56.00,
        items: [{ name: "Spaceman 18K Watermelon", qty: 2, price: 28.00 }],
    },
];

const getPaymentBadge = (type: Sale["paymentType"]) => {
    switch (type) {
        case "efectivo":
            return { label: "Efectivo", variant: "success" as const };
        case "transferencia":
            return { label: "Transferencia", variant: "info" as const };
        case "mixto":
            return { label: "Mixto", variant: "warn" as const };
    }
};

export const SalesPage = () => {
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
    const { toast } = useToast();

    const filteredSales = useMemo(() => {
        return MOCK_SALES.filter((sale) => {
            if (startDate && sale.date < startDate) return false;
            if (endDate && sale.date > endDate) return false;
            return true;
        });
    }, [startDate, endDate]);

    const totals = useMemo(() => {
        const cash = filteredSales.reduce(
            (sum, s) => sum + s.payments.filter((p) => p.method === "efectivo").reduce((a, p) => a + p.amount, 0),
            0
        );
        const transfer = filteredSales.reduce(
            (sum, s) => sum + s.payments.filter((p) => p.method === "transferencia").reduce((a, p) => a + p.amount, 0),
            0
        );
        return {
            sales: filteredSales.length,
            revenue: cash + transfer,
            cash,
            transfer,
            avgTicket: filteredSales.length > 0 ? (cash + transfer) / filteredSales.length : 0,
        };
    }, [filteredSales]);

    // Group sales by hour for hourly breakdown
    const hourlyBreakdown = useMemo(() => {
        const today = new Date().toISOString().split("T")[0];
        const todaySales = filteredSales.filter((s) => s.date === today);
        const hours: Record<string, { count: number; total: number }> = {};

        todaySales.forEach((sale) => {
            const hour = sale.time.split(":")[0] + ":00";
            if (!hours[hour]) hours[hour] = { count: 0, total: 0 };
            hours[hour].count += 1;
            hours[hour].total += sale.total;
        });

        return Object.entries(hours)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([hour, data]) => ({ hour, ...data }));
    }, [filteredSales]);

    const handleReprint = (sale: Sale) => {
        toast({ title: "Reimprimir recibo", description: `Recibo ${sale.id} enviado a impresora` });
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="text-sm uppercase tracking-widest text-muted">Ventas</p>
                    <h1 className="text-2xl font-semibold text-text">Historial de Ventas</h1>
                </div>
                <DateRangePicker
                    startDate={startDate}
                    endDate={endDate}
                    onStartChange={setStartDate}
                    onEndChange={setEndDate}
                />
            </div>

            {/* Summary Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card>
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <Receipt className="h-4 w-4" />
                            Total Ventas
                        </CardDescription>
                        <CardTitle>{totals.sales}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <DollarSign className="h-4 w-4" />
                            Ingresos Totales
                        </CardDescription>
                        <CardTitle className="text-accent">{formatCurrency(totals.revenue)}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <Banknote className="h-4 w-4" />
                            En Efectivo
                        </CardDescription>
                        <CardTitle className="text-success">{formatCurrency(totals.cash)}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <CreditCard className="h-4 w-4" />
                            En Transferencia
                        </CardDescription>
                        <CardTitle className="text-info">{formatCurrency(totals.transfer)}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardDescription className="flex items-center gap-2">
                            <Wallet className="h-4 w-4" />
                            Ticket Promedio
                        </CardDescription>
                        <CardTitle>{formatCurrency(totals.avgTicket)}</CardTitle>
                    </CardHeader>
                </Card>
            </div>

            {/* Hourly Breakdown */}
            {hourlyBreakdown.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Clock className="h-5 w-5 text-accent" />
                            Ventas por Hora (Hoy)
                        </CardTitle>
                        <CardDescription>Resumen de ventas por hora del día actual</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex flex-wrap gap-3">
                            {hourlyBreakdown.map((slot) => (
                                <div
                                    key={slot.hour}
                                    className="flex-1 min-w-[100px] rounded-xl bg-panel-2 p-3 text-center"
                                >
                                    <p className="text-sm font-semibold text-text">{slot.hour}</p>
                                    <p className="text-xs text-muted">{slot.count} ventas</p>
                                    <p className="text-sm font-semibold text-accent">{formatCurrency(slot.total)}</p>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Transaction Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Transacciones</CardTitle>
                    <CardDescription>Todas las ventas completadas</CardDescription>
                </CardHeader>
                <CardContent>
                    {filteredSales.length === 0 ? (
                        <EmptyState
                            title="Sin ventas"
                            description="No hay ventas en el rango seleccionado"
                            icon={<Calendar className="h-6 w-6" />}
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Orden</TableHead>
                                        <TableHead>Fecha</TableHead>
                                        <TableHead>Hora</TableHead>
                                        <TableHead className="text-center">Método</TableHead>
                                        <TableHead>Cajero</TableHead>
                                        <TableHead className="text-right">Efectivo</TableHead>
                                        <TableHead className="text-right">Transf.</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                        <TableHead className="text-center">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredSales.map((sale) => {
                                        const badge = getPaymentBadge(sale.paymentType);
                                        const cashPart = sale.payments.filter((p) => p.method === "efectivo").reduce((a, p) => a + p.amount, 0);
                                        const transferPart = sale.payments.filter((p) => p.method === "transferencia").reduce((a, p) => a + p.amount, 0);
                                        return (
                                            <TableRow key={sale.id}>
                                                <TableCell className="font-semibold">{sale.id}</TableCell>
                                                <TableCell className="text-muted">{sale.date}</TableCell>
                                                <TableCell className="text-muted">{sale.time}</TableCell>
                                                <TableCell className="text-center">
                                                    <Badge variant={badge.variant}>{badge.label}</Badge>
                                                </TableCell>
                                                <TableCell>{sale.cashier}</TableCell>
                                                <TableCell className="text-right font-medium text-success">
                                                    {cashPart > 0 ? formatCurrency(cashPart) : "—"}
                                                </TableCell>
                                                <TableCell className="text-right font-medium text-info">
                                                    {transferPart > 0 ? formatCurrency(transferPart) : "—"}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold text-accent">
                                                    {formatCurrency(sale.total)}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => setSelectedSale(sale)}
                                                            className="h-8 w-8 p-0"
                                                            aria-label={`Ver detalles de ${sale.id}`}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => handleReprint(sale)}
                                                            className="h-8 w-8 p-0"
                                                            aria-label={`Reimprimir ${sale.id}`}
                                                        >
                                                            <Printer className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Sale Detail Modal */}
            <Modal open={!!selectedSale} onOpenChange={(open) => !open && setSelectedSale(null)}>
                <ModalContent className="w-full max-w-lg mx-auto">
                    <ModalHeader>
                        <ModalTitle>Detalle de Venta {selectedSale?.id}</ModalTitle>
                    </ModalHeader>
                    {selectedSale && (
                        <ModalBody className="space-y-4">
                            {/* Sale info */}
                            <div className="grid grid-cols-2 gap-4 rounded-xl bg-panel-2 p-4">
                                <div>
                                    <p className="text-xs text-muted">Fecha</p>
                                    <p className="font-medium text-text">{selectedSale.date}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-muted">Hora</p>
                                    <p className="font-medium text-text">{selectedSale.time}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-muted">Cajero</p>
                                    <p className="font-medium text-text">{selectedSale.cashier}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-muted">Método de Pago</p>
                                    <Badge variant={getPaymentBadge(selectedSale.paymentType).variant}>
                                        {getPaymentBadge(selectedSale.paymentType).label}
                                    </Badge>
                                </div>
                            </div>

                            {/* Items */}
                            <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                                    Productos
                                </p>
                                <div className="space-y-2">
                                    {selectedSale.items.map((item, i) => (
                                        <div
                                            key={i}
                                            className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2"
                                        >
                                            <div>
                                                <p className="text-sm font-medium text-text">{item.name}</p>
                                                <p className="text-xs text-muted">
                                                    {item.qty} x {formatCurrency(item.price)}
                                                </p>
                                            </div>
                                            <p className="font-semibold text-accent">
                                                {formatCurrency(item.qty * item.price)}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Payment breakdown */}
                            {selectedSale.paymentType === "mixto" && (
                                <div>
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                                        Desglose de Pago
                                    </p>
                                    <div className="space-y-2">
                                        {selectedSale.payments.map((payment, i) => (
                                            <div
                                                key={i}
                                                className="flex items-center justify-between rounded-xl bg-panel-2 px-3 py-2"
                                            >
                                                <div className="flex items-center gap-2">
                                                    {payment.method === "efectivo" ? (
                                                        <Banknote className="h-4 w-4 text-success" />
                                                    ) : (
                                                        <CreditCard className="h-4 w-4 text-info" />
                                                    )}
                                                    <p className="text-sm font-medium text-text capitalize">
                                                        {payment.method}
                                                    </p>
                                                </div>
                                                <p className={`font-semibold ${payment.method === "efectivo" ? "text-success" : "text-info"}`}>
                                                    {formatCurrency(payment.amount)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Total */}
                            <div className="flex items-center justify-between rounded-xl bg-accent/10 px-4 py-3">
                                <p className="text-lg font-semibold text-text">Total</p>
                                <p className="text-2xl font-bold text-accent">
                                    {formatCurrency(selectedSale.total)}
                                </p>
                            </div>
                        </ModalBody>
                    )}
                    <ModalFooter>
                        <Button variant="outline" onClick={() => selectedSale && handleReprint(selectedSale)} className="gap-2">
                            <Printer className="h-4 w-4" />
                            Reimprimir
                        </Button>
                        <ModalClose asChild>
                            <Button>Cerrar</Button>
                        </ModalClose>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
};

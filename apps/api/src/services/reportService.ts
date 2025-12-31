/**
 * Report Service
 * Handles sales reports and analytics
 */

import { query } from '../config/database.js';
import { SalesReport, ReportFilters } from '../types/index.js';

const TENANT_ID = process.env.TENANT_ID || '00000000-0000-0000-0000-000000000001';

/**
 * Get sales report for a date range
 */
export async function getSalesReport(filters: ReportFilters): Promise<SalesReport> {
    const { from, to } = filters;

    // Main summary
    const summaryResult = await query<{
        total_sales: string;
        total_revenue: string;
        total_items: string;
    }>(
        `SELECT 
       COUNT(DISTINCT s.id) as total_sales,
       COALESCE(SUM(s.total), 0) as total_revenue,
       COALESCE(SUM(si.qty), 0) as total_items
     FROM sales s
     LEFT JOIN sale_items si ON s.id = si.sale_id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')`,
        [TENANT_ID, from, to]
    );

    const summary = summaryResult.rows[0];
    const totalSales = parseInt(summary.total_sales, 10);
    const totalRevenue = parseFloat(summary.total_revenue);
    const totalItems = parseFloat(summary.total_items);

    // Top products
    const topProductsResult = await query<{
        product_name: string;
        variant_sku: string;
        total_qty: string;
        total_revenue: string;
    }>(
        `SELECT 
       p.name as product_name,
       pv.sku as variant_sku,
       SUM(si.qty) as total_qty,
       SUM(si.line_total) as total_revenue
     FROM sale_items si
     JOIN sales s ON si.sale_id = s.id
     JOIN product_variants pv ON si.variant_id = pv.id
     JOIN products p ON pv.product_id = p.id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')
     GROUP BY p.name, pv.sku
     ORDER BY total_qty DESC
     LIMIT 10`,
        [TENANT_ID, from, to]
    );

    // Sales by payment method
    const salesByMethodResult = await query<{
        method: string;
        count: string;
        total: string;
    }>(
        `SELECT 
       py.method,
       COUNT(DISTINCT s.id) as count,
       SUM(py.amount) as total
     FROM payments py
     JOIN sales s ON py.sale_id = s.id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')
     GROUP BY py.method
     ORDER BY total DESC`,
        [TENANT_ID, from, to]
    );

    // Sales by date (daily breakdown)
    const salesByDateResult = await query<{
        date: string;
        count: string;
        revenue: string;
    }>(
        `SELECT 
       DATE(s.created_at) as date,
       COUNT(*) as count,
       SUM(s.total) as revenue
     FROM sales s
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')
     GROUP BY DATE(s.created_at)
     ORDER BY date ASC`,
        [TENANT_ID, from, to]
    );

    return {
        total_sales: totalSales,
        total_revenue: totalRevenue,
        avg_ticket: totalSales > 0 ? totalRevenue / totalSales : 0,
        total_items_sold: totalItems,
        top_products: topProductsResult.rows.map((row) => ({
            product_name: row.product_name,
            variant_sku: row.variant_sku || 'N/A',
            total_qty: parseFloat(row.total_qty),
            total_revenue: parseFloat(row.total_revenue),
        })),
        sales_by_method: salesByMethodResult.rows.map((row) => ({
            method: row.method,
            count: parseInt(row.count, 10),
            total: parseFloat(row.total),
        })),
        sales_by_date: salesByDateResult.rows.map((row) => ({
            date: row.date,
            count: parseInt(row.count, 10),
            revenue: parseFloat(row.revenue),
        })),
    };
}

/**
 * Get dashboard summary (today's stats)
 */
export async function getDashboardSummary(): Promise<{
    today: SalesReport;
    month: SalesReport;
    lowStockCount: number;
}> {
    const today = new Date().toISOString().split('T')[0];
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
        .toISOString()
        .split('T')[0];

    const [todayReport, monthReport, lowStockResult] = await Promise.all([
        getSalesReport({ from: today, to: today }),
        getSalesReport({ from: monthStart, to: today }),
        query<{ count: string }>(
            `SELECT COUNT(*) as count FROM inventory
       WHERE tenant_id = $1 AND stock <= 10 AND stock > 0`,
            [TENANT_ID]
        ),
    ]);

    return {
        today: todayReport,
        month: monthReport,
        lowStockCount: parseInt(lowStockResult.rows[0].count, 10),
    };
}

export const reportService = {
    getSalesReport,
    getDashboardSummary,
};

export default reportService;

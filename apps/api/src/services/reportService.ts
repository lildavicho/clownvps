/**
 * Report Service
 * Handles sales reports and analytics
 */

import { query } from '../config/database.js';
import { SalesReport, ReportFilters } from '../types/index.js';

const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

function getTenantIdFallback(): string {
    return process.env.TENANT_ID || DEFAULT_TENANT_ID;
}

/**
 * Get sales report for a date range
 */
export async function getSalesReport(filters: ReportFilters, tenantId?: string): Promise<SalesReport> {
    const { from, to } = filters;
    const scopedTenantId = tenantId || getTenantIdFallback();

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
     LEFT JOIN sale_items si ON si.tenant_id = s.tenant_id AND s.id = si.sale_id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')`,
        [scopedTenantId, from, to]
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
     JOIN sales s ON si.tenant_id = s.tenant_id AND si.sale_id = s.id
     JOIN product_variants pv ON pv.tenant_id = s.tenant_id AND si.variant_id = pv.id
     JOIN products p ON p.tenant_id = s.tenant_id AND pv.product_id = p.id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')
     GROUP BY p.name, pv.sku
     ORDER BY total_qty DESC
     LIMIT 10`,
        [scopedTenantId, from, to]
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
     JOIN sales s ON py.tenant_id = s.tenant_id AND py.sale_id = s.id
     WHERE s.tenant_id = $1
       AND s.status = 'paid'
       AND s.created_at >= $2::date
       AND s.created_at < ($3::date + interval '1 day')
     GROUP BY py.method
     ORDER BY total DESC`,
        [scopedTenantId, from, to]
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
        [scopedTenantId, from, to]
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
export async function getDashboardSummary(tenantId?: string): Promise<{
    today: SalesReport;
    month: SalesReport;
    lowStockCount: number;
}> {
    const scopedTenantId = tenantId || getTenantIdFallback();
    const today = new Date().toISOString().split('T')[0];
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
        .toISOString()
        .split('T')[0];

    const [todayReport, monthReport, lowStockResult] = await Promise.all([
        getSalesReport({ from: today, to: today }, scopedTenantId),
        getSalesReport({ from: monthStart, to: today }, scopedTenantId),
        query<{ count: string }>(
            `SELECT COUNT(*) as count FROM inventory
       WHERE tenant_id = $1 AND stock <= 10 AND stock > 0`,
            [scopedTenantId]
        ),
    ]);

    return {
        today: todayReport,
        month: monthReport,
        lowStockCount: parseInt(lowStockResult.rows[0].count, 10),
    };
}

export async function getTopProducts(
    filters: ReportFilters,
    tenantId: string,
    limit: number = 10
): Promise<Array<{ product_name: string; variant_sku: string; quantity_sold: number; revenue: number }>> {
    const { from, to } = filters;
    const capped = Math.max(1, Math.min(100, limit));

    const result = await query<{
        product_name: string;
        variant_sku: string | null;
        total_qty: string;
        total_revenue: string;
    }>(
        `
          select
            p.name as product_name,
            pv.sku as variant_sku,
            sum(si.qty) as total_qty,
            sum(si.line_total) as total_revenue
          from public.sale_items si
          join public.sales s on si.tenant_id = s.tenant_id and si.sale_id = s.id
          join public.product_variants pv on pv.tenant_id = s.tenant_id and pv.id = si.variant_id
          join public.products p on p.tenant_id = s.tenant_id and p.id = pv.product_id
          where s.tenant_id = $1
            and s.status = 'paid'
            and s.created_at >= $2::date
            and s.created_at < ($3::date + interval '1 day')
          group by p.name, pv.sku
          order by total_qty desc
          limit $4
        `,
        [tenantId, from, to, capped]
    );

    return result.rows.map((row) => ({
        product_name: row.product_name,
        variant_sku: row.variant_sku ?? 'N/A',
        quantity_sold: parseFloat(row.total_qty),
        revenue: parseFloat(row.total_revenue),
    }));
}

export async function getInventoryValue(tenantId: string, branchId?: string | null): Promise<{ total_value: number; total_items: number }> {
    const result = await query<{ total_value: string; total_items: string }>(
        `
          select
            coalesce(sum(i.stock * pv.cost), 0) as total_value,
            coalesce(sum(i.stock), 0) as total_items
          from public.inventory i
          join public.product_variants pv on pv.tenant_id = i.tenant_id and pv.id = i.variant_id
          where i.tenant_id = $1
            and ($2::uuid is null or i.branch_id = $2::uuid)
        `,
        [tenantId, branchId ?? null]
    );

    const row = result.rows[0];
    return {
        total_value: parseFloat(row.total_value),
        total_items: parseFloat(row.total_items),
    };
}

export async function getFinancialReport(
    tenantId: string,
    filters: ReportFilters
): Promise<{ revenue: number; cost: number; profit: number; profit_margin: number }> {
    const { from, to } = filters;

    const revenueResult = await query<{ revenue: string }>(
        `
          select coalesce(sum(total), 0) as revenue
          from public.sales
          where tenant_id = $1
            and status = 'paid'
            and created_at >= $2::date
            and created_at < ($3::date + interval '1 day')
        `,
        [tenantId, from, to]
    );

    const costResult = await query<{ cost: string }>(
        `
          select coalesce(sum(si.qty * pv.cost), 0) as cost
          from public.sale_items si
          join public.sales s on si.tenant_id = s.tenant_id and si.sale_id = s.id
          join public.product_variants pv on pv.tenant_id = s.tenant_id and pv.id = si.variant_id
          where s.tenant_id = $1
            and s.status = 'paid'
            and s.created_at >= $2::date
            and s.created_at < ($3::date + interval '1 day')
        `,
        [tenantId, from, to]
    );

    const revenue = parseFloat(revenueResult.rows[0].revenue);
    const cost = parseFloat(costResult.rows[0].cost);
    const profit = revenue - cost;
    const profit_margin = revenue > 0 ? profit / revenue : 0;

    return { revenue, cost, profit, profit_margin };
}

export const reportService = {
    getSalesReport,
    getDashboardSummary,
    getTopProducts,
    getInventoryValue,
    getFinancialReport,
};

export default reportService;

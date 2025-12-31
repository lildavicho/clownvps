// Export utilities for CSV, Excel (XLSX), and PDF
// Note: requires xlsx and jspdf packages

type ExportData = Record<string, unknown>[];

// CSV Export
export const exportToCSV = (data: ExportData, filename: string) => {
    if (data.length === 0) return;
    const firstRow = data[0];
    if (!firstRow) return;
    const headers = Object.keys(firstRow);
    const csvRows = [
        headers.join(","),
        ...data.map((row) =>
            headers.map((header) => {
                const value = row[header];
                const stringValue = String(value ?? "");
                return stringValue.includes(",") || stringValue.includes('"')
                    ? `"${stringValue.replace(/"/g, '""')}"`
                    : stringValue;
            }).join(",")
        ),
    ];

    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, `${filename}.csv`);
};

// Excel Export (requires xlsx)
export const exportToExcel = async (data: ExportData, filename: string, sheetName = "Data") => {
    try {
        const XLSX = await import("xlsx");
        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

        // Auto-size columns
        const maxWidths = Object.keys(data[0] || {}).map((key) => ({
            wch: Math.max(
                key.length,
                ...data.map((row) => String(row[key] ?? "").length)
            ),
        }));
        worksheet["!cols"] = maxWidths;

        XLSX.writeFile(workbook, `${filename}.xlsx`);
    } catch (error) {
        console.error("Excel export failed:", error);
        throw new Error("Failed to export Excel. Make sure xlsx is installed.");
    }
};

// Business info for reports
export const BUSINESS_INFO = {
    name: "Clown VPS",
    tagline: "Sistema de Ventas",
    // Se puede configurar desde settings
    address: "",
    phone: "",
    ruc: "",
};

// PDF Export with Clown VPS branding
export const exportToPDF = async (
    data: ExportData,
    filename: string,
    title: string,
    options?: {
        orientation?: "portrait" | "landscape";
        columns?: string[];
        dateRange?: { start: string; end: string };
        summary?: { label: string; value: string }[];
        showLogo?: boolean;
    }
) => {
    try {
        const jsPDF = (await import("jspdf")).default;
        const doc = new jsPDF({
            orientation: options?.orientation ?? "portrait",
            unit: "mm",
            format: "a4",
        });

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 15;
        let y = 15;

        // ===== HEADER CON LOGO CLOWN VPS =====
        // Logo placeholder (cuadro con iniciales)
        doc.setFillColor(22, 163, 74); // Verde accent
        doc.roundedRect(margin, y, 18, 18, 3, 3, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("CV", margin + 9, y + 11, { align: "center" });

        // Nombre de la empresa
        doc.setTextColor(30, 30, 30);
        doc.setFontSize(20);
        doc.setFont("helvetica", "bold");
        doc.text(BUSINESS_INFO.name, margin + 23, y + 8);

        // Tagline
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 100, 100);
        doc.text(BUSINESS_INFO.tagline, margin + 23, y + 14);

        // Fecha de generación (alineado a la derecha)
        const now = new Date();
        doc.setFontSize(9);
        doc.text(
            `Generado: ${formatDateTime(now)}`,
            pageWidth - margin,
            y + 8,
            { align: "right" }
        );

        y += 25;

        // ===== TÍTULO DEL REPORTE =====
        doc.setFillColor(245, 245, 245);
        doc.rect(margin, y - 4, pageWidth - margin * 2, 12, "F");
        doc.setTextColor(30, 30, 30);
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text(title, margin + 4, y + 4);

        // Rango de fechas si se proporciona
        if (options?.dateRange?.start && options?.dateRange?.end) {
            doc.setFontSize(9);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(100);
            doc.text(
                `Período: ${formatDate(options.dateRange.start)} - ${formatDate(options.dateRange.end)}`,
                pageWidth - margin - 4,
                y + 4,
                { align: "right" }
            );
        }

        y += 15;

        // ===== RESUMEN (si se proporciona) =====
        if (options?.summary && options.summary.length > 0) {
            const summaryBoxWidth = (pageWidth - margin * 2) / options.summary.length;

            options.summary.forEach((item, index) => {
                const x = margin + index * summaryBoxWidth;

                // Caja de resumen
                doc.setFillColor(250, 250, 250);
                doc.setDrawColor(220, 220, 220);
                doc.roundedRect(x + 2, y, summaryBoxWidth - 4, 18, 2, 2, "FD");

                // Label
                doc.setFontSize(8);
                doc.setTextColor(100);
                doc.setFont("helvetica", "normal");
                doc.text(item.label, x + summaryBoxWidth / 2, y + 6, { align: "center" });

                // Valor
                doc.setFontSize(12);
                doc.setTextColor(22, 163, 74);
                doc.setFont("helvetica", "bold");
                doc.text(item.value, x + summaryBoxWidth / 2, y + 14, { align: "center" });
            });

            y += 25;
        }

        // ===== TABLA DE DATOS =====
        const columns = options?.columns ?? Object.keys(data[0] || {});
        const colWidth = (pageWidth - margin * 2) / columns.length;

        // Header de tabla
        doc.setFillColor(22, 163, 74);
        doc.rect(margin, y - 5, pageWidth - margin * 2, 9, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        columns.forEach((col, i) => {
            doc.text(col.toUpperCase(), margin + i * colWidth + 3, y);
        });
        y += 8;

        // Filas de datos
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);

        data.forEach((row, rowIndex) => {
            // Nueva página si es necesario
            if (y > pageHeight - 30) {
                doc.addPage();
                y = 20;

                // Re-dibujar header de tabla en nueva página
                doc.setFillColor(22, 163, 74);
                doc.rect(margin, y - 5, pageWidth - margin * 2, 9, "F");
                doc.setTextColor(255);
                doc.setFontSize(9);
                doc.setFont("helvetica", "bold");
                columns.forEach((col, i) => {
                    doc.text(col.toUpperCase(), margin + i * colWidth + 3, y);
                });
                y += 8;
                doc.setFont("helvetica", "normal");
                doc.setFontSize(8);
            }

            // Fondo alternado
            if (rowIndex % 2 === 0) {
                doc.setFillColor(250, 250, 250);
                doc.rect(margin, y - 4, pageWidth - margin * 2, 7, "F");
            }

            // Datos de la fila
            doc.setTextColor(30, 30, 30);
            columns.forEach((col, i) => {
                const value = String(row[col] ?? "");
                const truncated = value.length > 22 ? value.slice(0, 19) + "..." : value;
                doc.text(truncated, margin + i * colWidth + 3, y);
            });
            y += 7;
        });

        // ===== FOOTER EN TODAS LAS PÁGINAS =====
        const totalPages = doc.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);

            // Línea separadora
            doc.setDrawColor(200, 200, 200);
            doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);

            // Texto del footer
            doc.setFontSize(8);
            doc.setTextColor(130, 130, 130);
            doc.setFont("helvetica", "normal");

            // Izquierda: nombre del sistema
            doc.text(`${BUSINESS_INFO.name} - ${BUSINESS_INFO.tagline}`, margin, pageHeight - 10);

            // Centro: número de página
            doc.text(
                `Página ${i} de ${totalPages}`,
                pageWidth / 2,
                pageHeight - 10,
                { align: "center" }
            );

            // Derecha: fecha/hora
            doc.text(
                formatDateTime(now),
                pageWidth - margin,
                pageHeight - 10,
                { align: "right" }
            );
        }

        doc.save(`${filename}.pdf`);
    } catch (error) {
        console.error("PDF export failed:", error);
        throw new Error("Failed to export PDF. Make sure jspdf is installed.");
    }
};

// Helper to download blob
const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

// Format currency
export const formatCurrency = (value: number, currency = "$") => {
    return `${currency}${value.toFixed(2)}`;
};

// Format date (es-EC)
export const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString("es-EC", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
};

// Format datetime (es-EC)
export const formatDateTime = (date: Date | string) => {
    return new Date(date).toLocaleString("es-EC", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
};

// Format time only
export const formatTime = (date: Date | string) => {
    return new Date(date).toLocaleTimeString("es-EC", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
};

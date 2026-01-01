/**
 * OpenAI Function Calling Tools Definition
 */

import type { ToolDefinition } from '../types/index.js';

export const TOOLS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'consultar_inventario',
      description:
        'Busca productos disponibles en el inventario de la tienda. Retorna lista con nombre, precio, stock y características. SIEMPRE usa esta herramienta antes de mencionar productos o disponibilidad.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Texto de búsqueda: puede ser marca (Geek Bar, Elf Bar, Lost Mary, RAZ, Spaceman), sabor (sandía, mango, menta), tipo de producto (disposable, pod), o nombre específico',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calcular_envio',
      description:
        'Calcula el costo de envío basado en coordenadas GPS o una dirección en texto. Úsala cuando el cliente envíe ubicación o escriba dirección.',
      parameters: {
        type: 'object',
        properties: {
          latitud: { type: 'number', description: 'Latitud GPS del cliente' },
          longitud: { type: 'number', description: 'Longitud GPS del cliente' },
          direccion: { type: 'string', description: 'Dirección en texto (si no hay GPS)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'crear_venta_pendiente',
      description:
        'Crea una venta PENDIENTE de aprobación humana. NO completa la venta ni descuenta inventario. Solo la registra para que un agente confirme el pago.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Array de productos a vender',
            items: {
              type: 'object',
              properties: {
                variant_id: { type: 'string', description: 'UUID del product_variant' },
                quantity: { type: 'number', description: 'Cantidad a vender' },
                name: { type: 'string', description: 'Nombre del producto (ej: Geek Bar Sandía 50mg)' },
                price: { type: 'number', description: 'Precio unitario' },
              },
              required: ['variant_id', 'quantity', 'name', 'price'],
            },
          },
          customer_phone: {
            type: 'string',
            description: 'Teléfono del cliente (sin @s.whatsapp.net)',
          },
          customer_name: {
            type: 'string',
            description: 'Nombre del cliente (opcional)',
          },
          payment_method: {
            type: 'string',
            enum: ['efectivo', 'transferencia'],
            description: 'Método de pago confirmado por el cliente',
          },
          shipping_address: {
            type: 'string',
            description: 'Dirección de texto (si la proporcionó)',
          },
          shipping_coords: {
            type: 'object',
            properties: {
              lat: { type: 'number' },
              lon: { type: 'number' },
            },
            description: 'Coordenadas GPS (si envió ubicación)',
          },
          shipping_cost: {
            type: 'number',
            description: 'Costo de envío calculado con calcular_envio',
          },
          total: {
            type: 'number',
            description: 'Total incluyendo envío',
          },
          notes: {
            type: 'string',
            description: 'Notas adicionales (opcional)',
          },
        },
        required: ['items', 'customer_phone', 'payment_method', 'total'],
      },
    },
  },
];

export default TOOLS;


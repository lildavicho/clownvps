/**
 * OpenAI Function Calling Tools Definition
 */

import { ToolDefinition } from '../types/index.js';

export const TOOLS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'consultar_inventario',
      description: 'Busca productos disponibles en el inventario de la tienda. Retorna lista con nombre, precio, stock y características. SIEMPRE usa esta herramienta antes de mencionar productos o disponibilidad.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Texto de búsqueda: puede ser marca (Geek Bar, Elf Bar, Lost Mary, RAZ, Spaceman), sabor (sandía, mango, menta, grape), tipo de producto (disposable, pod), o nombre específico'
          }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'calcular_envio',
      description: 'Calcula el costo de envío basado en las coordenadas GPS del cliente. Usa esta herramienta cuando el cliente envíe su ubicación de WhatsApp.',
      parameters: {
        type: 'object',
        properties: {
          latitud: {
            type: 'number',
            description: 'Latitud GPS de la ubicación del cliente'
          },
          longitud: {
            type: 'number',
            description: 'Longitud GPS de la ubicación del cliente'
          }
        },
        required: ['latitud', 'longitud']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'registrar_venta',
      description: 'Procesa y registra la venta en el sistema. SOLO llamar cuando el cliente haya confirmado explícitamente el pedido con palabras como "sí", "confirmo", "dale", "ok va". Descuenta automáticamente del inventario.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            description: 'Lista de productos a comprar',
            items: {
              type: 'object',
              properties: {
                variant_id: {
                  type: 'string',
                  description: 'ID único de la variante del producto'
                },
                qty: {
                  type: 'number',
                  description: 'Cantidad a comprar'
                },
                price: {
                  type: 'number',
                  description: 'Precio unitario del producto'
                }
              },
              required: ['variant_id', 'qty', 'price']
            }
          },
          customer_phone: {
            type: 'string',
            description: 'Número de teléfono del cliente (sin el código de país ni @s.whatsapp.net)'
          },
          payment_method: {
            type: 'string',
            enum: ['efectivo', 'transferencia'],
            description: 'Método de pago elegido por el cliente'
          },
          shipping_cost: {
            type: 'number',
            description: 'Costo de envío calculado previamente'
          },
          shipping_coords: {
            type: 'object',
            description: 'Coordenadas de entrega',
            properties: {
              lat: { type: 'number' },
              lon: { type: 'number' }
            }
          }
        },
        required: ['items', 'customer_phone', 'payment_method']
      }
    }
  }
];

export default TOOLS;

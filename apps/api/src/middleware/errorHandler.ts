/**
 * Global Error Handler Middleware
 */

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiError, ValidationError } from '../types/index.js';

export { ApiError };

export function errorHandler(
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction
): void {
    console.error('[Error]', {
        path: req.path,
        method: req.method,
        error: error instanceof Error ? error.message : error,
        stack: error instanceof Error ? error.stack : undefined,
    });

    // Zod validation errors
    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: error.errors.map((e) => ({
                field: e.path.join('.'),
                message: e.message,
            })),
        });
        return;
    }

    // Custom API errors
    if (error instanceof ApiError) {
        res.status(error.statusCode).json({
            success: false,
            error: error.message,
            code: error.code,
        });
        return;
    }

    // PostgreSQL errors
    if (error && typeof error === 'object' && 'code' in error) {
        const pgError = error as { code: string; message: string };

        // Unique constraint violation
        if (pgError.code === '23505') {
            res.status(409).json({
                success: false,
                error: 'Resource already exists',
                code: 'DUPLICATE',
            });
            return;
        }

        // Foreign key violation
        if (pgError.code === '23503') {
            res.status(400).json({
                success: false,
                error: 'Referenced resource not found',
                code: 'FK_VIOLATION',
            });
            return;
        }
    }

    // Default 500 error
    res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' && error instanceof Error
            ? error.message
            : undefined,
    });
}

/**
 * Async handler wrapper to catch errors in async route handlers
 */
export function asyncHandler(
    fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
    return (req: Request, res: Response, next: NextFunction): void => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

/**
 * Not found handler for unmatched routes
 */
export function notFoundHandler(req: Request, res: Response): void {
    res.status(404).json({
        success: false,
        error: `Route ${req.method} ${req.path} not found`,
        code: 'NOT_FOUND',
    });
}

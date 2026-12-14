import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const correlationId = (req.headers['x-correlation-id'] as string | undefined) ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        code = typeof record.code === 'string' ? record.code : `HTTP_${status}`;
        message = typeof record.message === 'string' ? record.message : message;
      }
    } else {
      // Log sanitized internal error server-side only; never leak DB/stack details to client
      const errName = exception instanceof Error ? exception.name : 'UnknownError';
      const errCode =
        typeof exception === 'object' && exception !== null && 'code' in exception
          ? String((exception as { code?: unknown }).code ?? '')
          : '';
      this.logger.error(`Unhandled error [${correlationId}] (${errName}${errCode ? `:${errCode}` : ''})`);
    }

    res.status(status).json({
      error: {
        code,
        message,
        correlationId,
        timestamp: new Date().toISOString(),
      },
    });
  }
}

import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import config from '../config';

// Error interface
interface AppError extends Error {
  statusCode?: number;
  status?: string;
  isOperational?: boolean;
}

// Request logging middleware
export const requestLogger = morgan(config.logging.format, {
  skip: (req: Request) => {
    // Skip logging for health check endpoints in production
    return config.server.nodeEnv === 'production' && req.url === '/health';
  }
});

// CORS configuration
export const corsMiddleware = cors({
  origin: config.server.nodeEnv === 'production' 
    ? ['https://yourdomain.com'] // Replace with actual production domains
    : ['http://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
});

// Security middleware
export const securityMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false, // Disable for API usage
});

// Rate limiting middleware
export const rateLimitMiddleware = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req: Request) => {
    // Skip rate limiting for health checks
    return req.url === '/health';
  },
});

// Request parsing middleware
export const bodyParsingMiddleware = [
  express.json({ limit: '10mb' }),
  express.urlencoded({ extended: true, limit: '10mb' }),
];

// Compression middleware
export const compressionMiddleware = compression({
  filter: (req: Request, res: Response) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  },
  threshold: 1024, // Only compress responses larger than 1KB
});

// Request ID middleware
export const requestIdMiddleware = (req: Request, res: Response, next: NextFunction) => {
  req.id = req.headers['x-request-id'] as string || 
           Math.random().toString(36).substring(2, 15);
  res.setHeader('X-Request-ID', req.id);
  next();
};

// Error handling middleware
export const errorHandler = (
  error: AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Set default error values
  error.statusCode = error.statusCode || 500;
  error.status = error.status || 'error';

  // Log error
  console.error(`Error ${error.statusCode}: ${error.message}`, {
    requestId: req.id,
    url: req.url,
    method: req.method,
    stack: error.stack,
  });

  // Send error response
  if (config.server.nodeEnv === 'development') {
    res.status(error.statusCode).json({
      status: error.status,
      error: error.message,
      stack: error.stack,
      requestId: req.id,
    });
  } else {
    // Production error response
    if (error.isOperational) {
      res.status(error.statusCode).json({
        status: error.status,
        message: error.message,
        requestId: req.id,
      });
    } else {
      // Programming or unknown error
      res.status(500).json({
        status: 'error',
        message: 'Something went wrong!',
        requestId: req.id,
      });
    }
  }
};

// 404 handler
export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({
    status: 'error',
    message: `Route ${req.originalUrl} not found`,
    requestId: req.id,
  });
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Apply all middleware to Express app
export const applyMiddleware = (app: Application): void => {
  // Security and parsing
  app.use(securityMiddleware);
  app.use(corsMiddleware);
  app.use(compressionMiddleware);
  app.use(requestIdMiddleware);
  app.use(requestLogger);
  
  // Rate limiting
  app.use(rateLimitMiddleware);
  
  // Body parsing
  app.use(...bodyParsingMiddleware);
  
  // Trust proxy for rate limiting and security headers
  app.set('trust proxy', 1);
};
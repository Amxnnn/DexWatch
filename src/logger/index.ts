/**
 * Logger Module
 * 
 * Centralized logging utility using Winston.
 * Provides structured logging with different log levels.
 */

import winston from 'winston';

/**
 * Creates and configures the Winston logger instance.
 */
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
  ),
  defaultMeta: { service: 'crypto-bot' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          return `${timestamp} [${level}]: ${message} ${
            Object.keys(meta).length ? JSON.stringify(meta, null, 2) : ''
          }`;
        })
      ),
    }),
  ],
});

/**
 * Initializes the logger module.
 * Sets up logging configuration and transports.
 */
export function init(): void {
  logger.info('Logger initialized');
}

/**
 * Exported logger instance for use throughout the application.
 */
export default logger;


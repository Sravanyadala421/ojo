import config from '../config';

export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug',
}

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  requestId: string | undefined;
  metadata: any;
}

class Logger {
  private static instance: Logger;

  private constructor() {}

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private shouldLog(level: LogLevel): boolean {
    const levels = [LogLevel.ERROR, LogLevel.WARN, LogLevel.INFO, LogLevel.DEBUG];
    const configLevel = config.logging.level as LogLevel;
    const configIndex = levels.indexOf(configLevel);
    const messageIndex = levels.indexOf(level);
    
    return messageIndex <= configIndex;
  }

  private formatLog(entry: LogEntry): string {
    const { level, message, timestamp, requestId, metadata } = entry;
    
    let logString = `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    
    if (requestId) {
      logString += ` (Request: ${requestId})`;
    }
    
    if (metadata) {
      logString += `\nMetadata: ${JSON.stringify(metadata, null, 2)}`;
    }
    
    return logString;
  }

  private log(level: LogLevel, message: string, requestId?: string, metadata?: any): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      requestId,
      metadata,
    };

    const formattedLog = this.formatLog(entry);

    switch (level) {
      case LogLevel.ERROR:
        console.error(formattedLog);
        break;
      case LogLevel.WARN:
        console.warn(formattedLog);
        break;
      case LogLevel.INFO:
        console.info(formattedLog);
        break;
      case LogLevel.DEBUG:
        console.debug(formattedLog);
        break;
    }
  }

  public error(message: string, requestId?: string, metadata?: any): void {
    this.log(LogLevel.ERROR, message, requestId, metadata);
  }

  public warn(message: string, requestId?: string, metadata?: any): void {
    this.log(LogLevel.WARN, message, requestId, metadata);
  }

  public info(message: string, requestId?: string, metadata?: any): void {
    this.log(LogLevel.INFO, message, requestId, metadata);
  }

  public debug(message: string, requestId?: string, metadata?: any): void {
    this.log(LogLevel.DEBUG, message, requestId, metadata);
  }
}

export default Logger.getInstance();
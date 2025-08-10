import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface Config {
  server: {
    port: number;
    host: string;
    nodeEnv: string;
  };
  database: {
    mongoUri: string;
    mongoTestUri: string;
  };
  redis: {
    url: string;
    password: string | undefined;
    db: number;
  };
  security: {
    jwtSecret: string;
    jwtExpiresIn: string;
    bcryptRounds: number;
  };
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  externalApis: {
    wikipediaBase: string;
    wikidataSparql: string;
    youtubeApiKey: string | undefined;
    bingSearchApiKey: string | undefined;
    googleSearchApiKey: string | undefined;
  };
  cache: {
    ttlHours: number;
    refreshThresholdHours: number;
  };
  logging: {
    level: string;
    format: string;
  };
}

const config: Config = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || 'localhost',
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  database: {
    mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/knowit-app',
    mongoTestUri: process.env.MONGODB_TEST_URI || 'mongodb://localhost:27017/knowit-app-test',
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || '0', 10),
  },
  security: {
    jwtSecret: process.env.JWT_SECRET || 'fallback-secret-change-this',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || '12', 10),
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  externalApis: {
    wikipediaBase: process.env.WIKIPEDIA_API_BASE || 'https://en.wikipedia.org/api/rest_v1',
    wikidataSparql: process.env.WIKIDATA_SPARQL_ENDPOINT || 'https://query.wikidata.org/sparql',
    youtubeApiKey: process.env.YOUTUBE_API_KEY,
    bingSearchApiKey: process.env.BING_SEARCH_API_KEY,
    googleSearchApiKey: process.env.GOOGLE_SEARCH_API_KEY,
  },
  cache: {
    ttlHours: parseInt(process.env.CACHE_TTL_HOURS || '24', 10),
    refreshThresholdHours: parseInt(process.env.CACHE_REFRESH_THRESHOLD_HOURS || '20', 10),
  },
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'combined',
  },
};

// Validation
if (config.server.nodeEnv === 'production') {
  if (config.security.jwtSecret === 'fallback-secret-change-this') {
    throw new Error('JWT_SECRET must be set in production');
  }
  if (!config.database.mongoUri.includes('mongodb://') && !config.database.mongoUri.includes('mongodb+srv://')) {
    throw new Error('Invalid MONGODB_URI format');
  }
}

export default config;
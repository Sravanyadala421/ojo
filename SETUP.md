# KnowIt Application Setup Guide

## Quick Start

### Option 1: Using Docker (Recommended for Development)

1. **Start the databases:**
```bash
docker-compose -f docker-compose.dev.yml up -d
```

2. **Install dependencies:**
```bash
npm install
```

3. **Start the development server:**
```bash
npm run dev
```

4. **Access the application:**
   - API: http://localhost:3000/api
   - Health Check: http://localhost:3000/health
   - Redis Commander: http://localhost:8081 (optional GUI for Redis)

### Option 2: Local Installation

1. **Install Prerequisites:**
   - Node.js 18+
   - MongoDB 7+
   - Redis 7+

2. **Start MongoDB:**
```bash
# macOS with Homebrew
brew services start mongodb-community

# Ubuntu/Debian
sudo systemctl start mongod

# Windows
net start MongoDB
```

3. **Start Redis:**
```bash
# macOS with Homebrew
brew services start redis

# Ubuntu/Debian
sudo systemctl start redis-server

# Windows
redis-server
```

4. **Install dependencies and start:**
```bash
npm install
npm run dev
```

## Project Structure

```
knowit-app/
├── src/
│   ├── config/          # Configuration files
│   │   ├── index.ts     # Main configuration
│   │   ├── database.ts  # MongoDB connection
│   │   └── redis.ts     # Redis connection
│   ├── middleware/      # Express middleware
│   │   └── index.ts     # All middleware setup
│   ├── utils/           # Utility functions
│   │   ├── logger.ts    # Logging utility
│   │   └── errors.ts    # Custom error classes
│   ├── types/           # TypeScript definitions
│   │   └── express.d.ts # Express type extensions
│   ├── __tests__/       # Test files
│   │   └── server.test.ts
│   └── server.ts        # Main server file
├── scripts/             # Utility scripts
│   ├── start-dev.js     # Development startup script
│   └── mongo-init.js    # MongoDB initialization
├── docker-compose.dev.yml # Docker development setup
├── .env.example         # Environment variables template
├── .env                 # Environment variables (local)
├── package.json         # Dependencies and scripts
├── tsconfig.json        # TypeScript configuration
├── jest.config.js       # Jest testing configuration
└── nodemon.json         # Nodemon configuration
```

## Environment Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

### Key Environment Variables:

- `NODE_ENV`: development/production
- `PORT`: Server port (default: 3000)
- `MONGODB_URI`: MongoDB connection string
- `REDIS_URL`: Redis connection string
- `JWT_SECRET`: Secret for JWT tokens (change in production!)

## Available Scripts

```bash
# Development
npm run dev              # Start with hot reload
npm run start:dev        # Start with prerequisites check

# Production
npm run build            # Compile TypeScript
npm start               # Start compiled server

# Testing
npm test                # Run all tests
npm run test:watch      # Run tests in watch mode

# Utilities
npm run clean           # Clean build directory
npm run lint            # Run linting (placeholder)
```

## Database Setup

### MongoDB Collections

The application will automatically create these collections:
- `users` - User accounts and authentication
- `persons` - Biographical data cache
- `search_history` - User search history
- `bookmarks` - User bookmarks

### Redis Cache Structure

- `person:{id}` - Cached person data
- `search:{query}` - Cached search results
- `user_session:{token}` - User session data

## API Endpoints

### Health & Status
- `GET /health` - System health check
- `GET /api` - API information

### Future Endpoints (to be implemented)
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/search` - Person search
- `GET /api/person/:id` - Person details
- `GET /api/user/history` - Search history
- `POST /api/user/bookmark` - Add bookmark

## Development Workflow

1. **Start databases:** `docker-compose -f docker-compose.dev.yml up -d`
2. **Install dependencies:** `npm install`
3. **Start development server:** `npm run dev`
4. **Run tests:** `npm test`
5. **Make changes** and server will auto-reload
6. **Stop databases:** `docker-compose -f docker-compose.dev.yml down`

## Testing

The project uses Jest with Supertest for API testing:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run specific test file
npx jest server.test.ts
```

## Troubleshooting

### Common Issues

1. **Port already in use:**
   - Change `PORT` in `.env`
   - Kill process: `lsof -ti:3000 | xargs kill -9` (macOS/Linux)

2. **MongoDB connection failed:**
   - Ensure MongoDB is running
   - Check `MONGODB_URI` in `.env`
   - Verify MongoDB service status

3. **Redis connection failed:**
   - Ensure Redis is running
   - Check `REDIS_URL` in `.env`
   - Verify Redis service status

4. **TypeScript compilation errors:**
   - Run `npm run build` to see detailed errors
   - Check TypeScript configuration in `tsconfig.json`

### Logs and Debugging

- Application logs are output to console
- Set `LOG_LEVEL=debug` in `.env` for verbose logging
- Use `NODE_ENV=development` for detailed error messages

## Next Steps

After completing the basic setup, you can proceed to implement:

1. **Database Models** (Task 2.1-2.3)
2. **External API Integration** (Task 3.1-3.4)
3. **Data Aggregation** (Task 4.1-4.3)
4. **Search Module** (Task 5.1-5.3)
5. **User Management** (Task 6.1-6.3)

Each task builds upon this foundation and can be implemented incrementally.
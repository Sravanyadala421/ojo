# KnowIt Application

Evidence-first biography aggregation system that provides comprehensive, structured information about individuals through real-time data fetching and intelligent caching.

## Features

- **Person Information Search**: Search for individuals and get comprehensive biographical data
- **Educational Background**: View complete educational history with institutions and degrees
- **Career Timeline**: Interactive timeline visualization of career milestones
- **Achievement Tracking**: Notable achievements, awards, and recognitions
- **User Authentication**: Secure user accounts with search history and bookmarks
- **Data Caching**: Intelligent caching with Redis for optimal performance
- **External API Integration**: Wikipedia, LinkedIn, academic databases, and web scraping
- **Responsive Design**: Mobile-first responsive interface

## Tech Stack

- **Backend**: Node.js, TypeScript, Express.js
- **Database**: MongoDB with Mongoose ODM
- **Cache**: Redis
- **Authentication**: JWT with bcrypt
- **Testing**: Jest with Supertest
- **Development**: Nodemon, ts-node

## Prerequisites

- Node.js 18+ 
- MongoDB 7+
- Redis 7+
- npm or yarn

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd knowit-app
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Start MongoDB and Redis services

5. Run the application:
```bash
# Development
npm run dev

# Production build
npm run build
npm start
```

## Development

```bash
# Start development server with hot reload
npm run dev

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Build for production
npm run build
```

## API Endpoints

### Health Check
- `GET /health` - System health status

### Core API
- `GET /api` - API information

## Environment Variables

See `.env.example` for all available configuration options.

## Project Structure

```
src/
├── config/          # Configuration files
├── middleware/      # Express middleware
├── utils/          # Utility functions
├── types/          # TypeScript type definitions
├── __tests__/      # Test files
└── server.ts       # Main server file
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

MIT License
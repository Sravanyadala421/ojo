import request from 'supertest';
import express from 'express';
import Server from '../server';

// Mock the database and redis connections for testing
jest.mock('../config/database', () => ({
  connect: jest.fn().mockResolvedValue(undefined),
  disconnect: jest.fn().mockResolvedValue(undefined),
  healthCheck: jest.fn().mockResolvedValue({ status: 'healthy', details: {} }),
}));

jest.mock('../config/redis', () => ({
  connect: jest.fn().mockResolvedValue(undefined),
  disconnect: jest.fn().mockResolvedValue(undefined),
  healthCheck: jest.fn().mockResolvedValue({ status: 'healthy', details: {} }),
}));

describe('Server', () => {
  let app: express.Application;

  beforeAll(() => {
    // Create a test server instance
    const server = new Server();
    app = (server as any).app; // Access private app property for testing
  });

  describe('Health Check', () => {
    it('should return healthy status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toMatchObject({
        status: 'healthy',
        services: {
          database: { status: 'healthy' },
          redis: { status: 'healthy' },
        },
      });
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.version).toBeDefined();
      expect(response.body.environment).toBeDefined();
    });
  });

  describe('API Endpoint', () => {
    it('should return API information', async () => {
      const response = await request(app)
        .get('/api')
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'KnowIt API Server',
        version: '1.0.0',
      });
      expect(response.body.timestamp).toBeDefined();
    });
  });

  describe('404 Handler', () => {
    it('should return 404 for unknown routes', async () => {
      const response = await request(app)
        .get('/unknown-route')
        .expect(404);

      expect(response.body).toMatchObject({
        status: 'error',
        message: 'Route /unknown-route not found',
      });
      expect(response.body.requestId).toBeDefined();
    });
  });
});
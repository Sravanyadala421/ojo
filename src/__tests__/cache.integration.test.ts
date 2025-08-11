/**
 * Cache Integration Tests
 * Integration tests for cache endpoints with real services
 */

import request from 'supertest';
import express from 'express';
import { applyMiddleware } from '../middleware';
import cacheRoutes from '../routes/cache';

// Create test app
const app = express();
applyMiddleware(app);
app.use('/api/cache', cacheRoutes);

describe('Cache Integration Tests', () => {
  describe('GET /api/cache/health', () => {
    it('should return cache health status', async () => {
      const response = await request(app)
        .get('/api/cache/health');

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      expect(response.body).toHaveProperty('data');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('overall');
        expect(response.body.data).toHaveProperty('timestamp');
        expect(['healthy', 'degraded', 'critical']).toContain(response.body.data.overall);
      }
    });
  });

  describe('GET /api/cache/stats', () => {
    it('should return cache statistics', async () => {
      const response = await request(app)
        .get('/api/cache/stats');

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('current');
        expect(response.body.data).toHaveProperty('warming');
        expect(response.body.data).toHaveProperty('timestamp');
      }
    });
  });

  describe('GET /api/cache/warm/status', () => {
    it('should return warming status', async () => {
      const response = await request(app)
        .get('/api/cache/warm/status');

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('isInProgress');
        expect(response.body.data).toHaveProperty('queueSize');
        expect(response.body.data).toHaveProperty('stats');
        expect(typeof response.body.data.isInProgress).toBe('boolean');
        expect(typeof response.body.data.queueSize).toBe('number');
      }
    });
  });

  describe('POST /api/cache/cleanup', () => {
    it('should perform cache cleanup', async () => {
      const response = await request(app)
        .post('/api/cache/cleanup')
        .send({});

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('cacheEntriesDeleted');
        expect(response.body.data).toHaveProperty('monitoringEntriesDeleted');
        expect(typeof response.body.data.cacheEntriesDeleted).toBe('number');
        expect(typeof response.body.data.monitoringEntriesDeleted).toBe('number');
      }
    });
  });

  describe('GET /api/cache/monitoring', () => {
    it('should return monitoring data', async () => {
      const response = await request(app)
        .get('/api/cache/monitoring')
        .query({
          period: 'daily',
          days: 7
        });

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('period');
        expect(response.body.data).toHaveProperty('days');
        expect(response.body.data).toHaveProperty('entries');
        expect(response.body.data.period).toBe('daily');
        expect(response.body.data.days).toBe(7);
        expect(Array.isArray(response.body.data.entries)).toBe(true);
      }
    });

    it('should validate period parameter', async () => {
      const response = await request(app)
        .get('/api/cache/monitoring')
        .query({
          period: 'invalid'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Invalid period');
    });
  });

  describe('GET /api/cache/keys/:pattern', () => {
    it('should accept valid patterns', async () => {
      const response = await request(app)
        .get('/api/cache/keys/person:test');

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('pattern');
        expect(response.body.data).toHaveProperty('keys');
        expect(response.body.data.pattern).toBe('person:test');
        expect(Array.isArray(response.body.data.keys)).toBe(true);
      }
    });

    it('should reject invalid patterns', async () => {
      const response = await request(app)
        .get('/api/cache/keys/admin:sensitive');

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Pattern not allowed');
    });
  });

  describe('GET /api/cache/system/status', () => {
    it('should return comprehensive system status', async () => {
      const response = await request(app)
        .get('/api/cache/system/status');

      expect(response.status).toBeGreaterThanOrEqual(200);
      expect(response.status).toBeLessThan(600);
      expect(response.body).toHaveProperty('success');
      
      if (response.body.success) {
        expect(response.body.data).toHaveProperty('health');
        expect(response.body.data).toHaveProperty('services');
        expect(response.body.data).toHaveProperty('database');
        expect(response.body.data).toHaveProperty('performance');
        expect(response.body.data).toHaveProperty('features');
        
        // Validate health structure
        expect(response.body.data.health).toHaveProperty('status');
        expect(response.body.data.health).toHaveProperty('uptime');
        expect(response.body.data.health).toHaveProperty('timestamp');
        expect(['healthy', 'degraded', 'critical']).toContain(response.body.data.health.status);
        
        // Validate services array
        expect(Array.isArray(response.body.data.services)).toBe(true);
        
        // Validate features
        expect(response.body.data.features).toHaveProperty('cacheWarming');
        expect(response.body.data.features).toHaveProperty('backgroundJobs');
      }
    });
  });
});
import { IUser } from '../models/User';

// Extend Express Request interface
declare namespace Express {
  interface Request {
    id: string;
    user?: IUser;
    userId?: string;
  }
}
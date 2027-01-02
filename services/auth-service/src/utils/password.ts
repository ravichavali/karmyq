import bcrypt from 'bcryptjs';

export const MIN_PASSWORD_LENGTH = 8;

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, 10);

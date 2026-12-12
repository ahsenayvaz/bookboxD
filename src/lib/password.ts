import "server-only";
import bcrypt from "bcryptjs";

// NFA-01: Passwörter werden ausschließlich als bcrypt-Hash gespeichert
export const BCRYPT_ROUNDS = 12;

export function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

import { randomBytes, scryptSync } from 'node:crypto';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const terminal = readline.createInterface({ input: stdin, output: stdout });
const password = await terminal.question('Admin password: ');
terminal.close();
if (!password) throw new Error('Password cannot be empty');
const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, salt, 64).toString('hex');
console.log(`ADMIN_PASSWORD_HASH=scrypt$${salt}$${hash}`);

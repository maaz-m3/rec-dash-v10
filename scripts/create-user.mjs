import { randomBytes, createHash } from 'node:crypto';

const name = process.argv[2];
if (!/^[a-zA-Z0-9._-]{1,64}$/.test(name || '')) throw Error('Provide a username');
const password = randomBytes(24).toString('base64url');
console.error('One-time display of generated password:', password);
console.log(JSON.stringify({ [name]: createHash('sha256').update(password).digest('hex') }));

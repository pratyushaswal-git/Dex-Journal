#!/usr/bin/env node
/**
 * Sets APP_PIN_HASH in .env.local.
 *
 * The PIN is read from the terminal with echo off and hashed here, so it never
 * appears on screen, in shell history, or in a chat log. Only the bcrypt hash
 * is written to disk.
 *
 *   npm run set-pin
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import bcrypt from 'bcryptjs';

const ENV_PATH = resolve(process.cwd(), '.env.local');
const ROUNDS = 12;

function prompt(question) {
  return new Promise((resolvePrompt, reject) => {
    const { stdin, stdout } = process;

    if (!stdin.isTTY) {
      reject(new Error('Needs an interactive terminal — run it directly, not through a pipe.'));
      return;
    }

    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';

    const onData = (char) => {
      switch (char) {
        case '\r':
        case '\n':
        case '': // Ctrl-D
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          resolvePrompt(value);
          break;
        case '': // Ctrl-C
          stdin.setRawMode(false);
          stdout.write('\n');
          process.exit(130);
          break;
        case '': // Backspace
        case '\b':
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write('\b \b');
          }
          break;
        default:
          // Ignore control characters; accept the rest.
          if (char >= ' ') {
            value += char;
            stdout.write('·');
          }
      }
    };

    stdin.on('data', onData);
  });
}

/**
 * dotenv expands `$NAME` as a variable reference, and a bcrypt hash is all
 * dollar signs — `$2a$12$<salt>` loses its prefix and salt entirely, leaving a
 * truncated string that fails every comparison. Quoting the value does not
 * help; only escaping the dollars does.
 */
function escapeForEnv(value) {
  return value.replace(/\$/g, '\\$');
}

function upsertEnv(contents, key, value) {
  const line = `${key}=${escapeForEnv(value)}`;
  const pattern = new RegExp(`^${key}=.*$`, 'm');
  return pattern.test(contents)
    ? contents.replace(pattern, line)
    : `${contents.trimEnd()}\n${line}\n`;
}

const pin = await prompt('New PIN: ');

if (!/^\d{4,10}$/.test(pin)) {
  console.error('\nPIN must be 4–10 digits.');
  process.exit(1);
}

const confirmation = await prompt('Confirm:  ');

if (pin !== confirmation) {
  console.error('\nThose did not match. Nothing was changed.');
  process.exit(1);
}

if (!existsSync(ENV_PATH)) {
  console.error(`\nNo .env.local at ${ENV_PATH}. Copy .env.example first.`);
  process.exit(1);
}

const hash = bcrypt.hashSync(pin, ROUNDS);
writeFileSync(ENV_PATH, upsertEnv(readFileSync(ENV_PATH, 'utf8'), 'APP_PIN_HASH', hash));

console.log('\nAPP_PIN_HASH written to .env.local.');
console.log('Restart the dev server — Next only reads .env.local at startup.');
console.log(
  'In Vercel, paste the hash UNESCAPED (no backslashes): the dashboard stores\n' +
    'values literally, so the escaping is a dotenv-file concern only.'
);
console.log(`\n  ${hash}\n`);

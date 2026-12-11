#!/usr/bin/env node
/**
 * Renders nginx.conf for native Windows & Linux installations.
 * Keeps full parity with deploy/site/nginx (SPA, /api + WebSocket, /uploads, /runtime, ports 9001-9050).
 */
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    const value = argv[i + 1];
    if (key && value !== undefined) opts[key] = value;
  }
  return opts;
}

const toNginxPath = (p) => path.resolve(p).replace(/\\/g, '/');

const opts = parseArgs(process.argv.slice(2));
const outputPath = opts.output;
const webRoot = toNginxPath(opts['web-root'] || './web/dist');
const dataDir = toNginxPath(opts['data-dir'] || './data');
const mimeTypesPath = toNginxPath(opts['mime-types'] || './mime.types');
const httpPort = Number(opts['http-port'] || 18080);
const apiPort = Number(opts['api-port'] || 3000);
const runtimeFirst = Number(opts['runtime-first'] || 9001);
const runtimeLast = Number(opts['runtime-last'] || 9050);
const bindAddress = (opts['bind-address'] || '').trim();
const listenPrefix = bindAddress && bindAddress !== '0.0.0.0' ? `${bindAddress}:` : '';

if (!outputPath) {
  console.error('Missing --output <path-to-nginx.conf>');
  process.exit(1);
}

const tempDir = `${dataDir}/nginx-temp`;
const logDir = `${dataDir}/logs`;
fs.mkdirSync(path.resolve(dataDir, 'nginx-temp'), { recursive: true });
fs.mkdirSync(path.resolve(dataDir, 'logs'), { recursive: true });

const runtimeListenLines = [];
if (runtimeFirst >= 1024 && runtimeLast >= runtimeFirst && runtimeLast <= 65535) {
  for (let p = runtimeFirst; p <= runtimeLast; p += 1) {
    runtimeListenLines.push(`        listen ${listenPrefix}${p};`);
  }
}

const runtimeServerBlock =
  runtimeListenLines.length > 0
    ? `
    server {
${runtimeListenLines.join('\n')}
        server_name _;
        client_max_body_size 0;

        location / {
            proxy_pass http://fine_server;
            proxy_http_version 1.1;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header X-Fine-Runtime-Port $server_port;
            proxy_set_header Upgrade           $http_upgrade;
            proxy_set_header Connection        $connection_upgrade;
            proxy_read_timeout  3600s;
            proxy_send_timeout  3600s;
            proxy_buffering off;
        }
    }
`
    : '';

const conf = `worker_processes auto;
error_log "${logDir}/nginx-error.log" warn;
pid "${tempDir}/nginx.pid";

events {
    worker_connections 1024;
}

http {
    include "${mimeTypesPath}";
    default_type application/octet-stream;
    sendfile on;
    keepalive_timeout 65;
    server_tokens off;
    access_log "${logDir}/nginx-access.log";

    client_body_temp_path "${tempDir}/client_body";
    proxy_temp_path       "${tempDir}/proxy";
    fastcgi_temp_path     "${tempDir}/fastcgi";
    uwsgi_temp_path       "${tempDir}/uwsgi";
    scgi_temp_path        "${tempDir}/scgi";

    map $http_upgrade $connection_upgrade {
        default upgrade;
        ''      close;
    }

    upstream fine_server {
        server 127.0.0.1:${apiPort};
        keepalive 32;
    }

    server {
        listen ${listenPrefix}${httpPort};
        server_name _;
        root "${webRoot}";
        client_max_body_size 0;

        location = /nginx-health {
            access_log off;
            return 200 "ok\\n";
        }

        location /api/ {
            proxy_pass http://fine_server;
            proxy_http_version 1.1;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header X-Fine-Runtime-Port "";
            proxy_set_header Upgrade           $http_upgrade;
            proxy_set_header Connection        $connection_upgrade;
            proxy_read_timeout  3600s;
            proxy_send_timeout  3600s;
            proxy_buffering off;
        }

        location /uploads/ {
            proxy_pass http://fine_server;
            proxy_http_version 1.1;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header X-Fine-Runtime-Port "";
        }

        location /runtime {
            proxy_pass http://fine_server;
            proxy_http_version 1.1;
            proxy_set_header Host              $http_host;
            proxy_set_header X-Real-IP         $remote_addr;
            proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header X-Fine-Runtime-Port "";
        }

        location /assets/ {
            try_files $uri =404;
            add_header Cache-Control "public, max-age=31536000, immutable";
        }

        location / {
            try_files $uri $uri/ /index.html;
        }

        location = /index.html {
            add_header Cache-Control "no-store";
        }
    }
${runtimeServerBlock}
}
`;

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
fs.writeFileSync(outputPath, conf, 'utf8');
console.log(`Generated ${outputPath}`);

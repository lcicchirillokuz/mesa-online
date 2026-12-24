/**
 * Servidor en modo desarrollo: compila src/server con esbuild cada vez que
 * cambia un archivo y reinicia Node. (Funciona igual en Windows, Mac y Linux.)
 */
const esbuild = require('esbuild');
const { spawn } = require('node:child_process');

let proceso = null;
function reiniciar() {
  if (proceso) proceso.kill();
  proceso = spawn(process.execPath, ['dist/server/index.cjs'], {
    stdio: 'inherit',
    env: { ...process.env, PORT: process.env.PORT || '8000' },
  });
}

(async () => {
  const ctx = await esbuild.context({
    entryPoints: ['src/server/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    packages: 'external',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    outfile: 'dist/server/index.cjs',
    logLevel: 'warning',
    plugins: [
      {
        name: 'reiniciar',
        setup(build) {
          build.onEnd((r) => {
            if (r.errors.length === 0) {
              console.log('[servidor] compilado, (re)iniciando…');
              reiniciar();
            }
          });
        },
      },
    ],
  });
  await ctx.watch();
})();

process.on('SIGINT', () => {
  if (proceso) proceso.kill();
  process.exit(0);
});
process.on('SIGTERM', () => {
  if (proceso) proceso.kill();
  process.exit(0);
});

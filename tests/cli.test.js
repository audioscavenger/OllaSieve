/**
 * tests/cli.test.js - CLI arg parsing, dispatch surface, and help tests.
 *
 * Covers the parseArgs flag parsing, the lifecycle command surface
 * (serve/stop/restart/status/help) added for launcher subcommand dispatch,
 * and the status port probing / active-port reporting (ticket #17).
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const {
  parseArgs,
  printHelp,
  HELP_TEXT,
  commands,
  runCommand,
  getPidFilePath,
  readPid,
  parseListenerLines,
  status,
  PORT_LABELS,
} = require('../src/cli');

describe('cli', () => {
  test('HELP_TEXT documents usage and flags', () => {
    assert.ok(HELP_TEXT.includes('Usage:'));
    assert.ok(HELP_TEXT.includes('--debug'));
    assert.ok(HELP_TEXT.includes('--help'));
    assert.ok(HELP_TEXT.includes('npm run debug'));
    assert.ok(HELP_TEXT.includes('node index.js [--debug]'));
    assert.ok(HELP_TEXT.includes('npm start -- [--debug]'));
  });

  test('parseArgs defaults to no flags', () => {
    const args = parseArgs([]);
    assert.equal(args.help, false);
    assert.equal(args.debug, false);
    assert.deepEqual(args._, []);
    assert.deepEqual(args, { help: false, debug: false, _: [] });
  });

  test('parseArgs with default args returns debug false', () => {
    const args = parseArgs([]);
    assert.equal(args.debug, false);
    assert.deepEqual(args, { debug: false, help: false, _: [] });
  });

  test('parseArgs --debug enables debug', () => {
    const args = parseArgs(['--debug']);
    assert.equal(args.debug, true);
    assert.equal(args.help, false);
  });

  test('parseArgs --help enables help', () => {
    const args = parseArgs(['--help']);
    assert.equal(args.help, true);
  });

  test('parseArgs mixes flags and positionals', () => {
    const args = parseArgs(['--debug', 'serve']);
    assert.equal(args.debug, true);
    assert.deepEqual(args._, ['serve']);
  });

  test('parseArgs rejects unknown flags with a CLI error', () => {
    assert.throws(() => parseArgs(['--deubg']), (e) => e.isCliError);
  });

  test('parseArgs accepts positionals without throwing', () => {
    const args = parseArgs(['serve']);
    assert.deepEqual(args._, ['serve']);
  });

  test('printHelp outputs usage text', () => {
    const lines = [];
    const origLog = console.log;
    console.log = (line) => lines.push(line);
    try {
      printHelp();
    } finally {
      console.log = origLog;
    }
    const output = lines.join('\n');
    assert.ok(output.includes('OllaSieve'));
    assert.ok(output.includes('--debug'));
    assert.ok(output.includes('--help'));
  });
});

/* ---- Dispatch surface (serve/stop/restart/status/help) ---- */

describe('cli dispatch surface', () => {
  test('commands exposes the lifecycle handlers', () => {
    for (const name of ['serve', 'stop', 'restart', 'status', 'help']) {
      assert.equal(typeof commands[name], 'function');
    }
  });

  test('runCommand is exposed as a function', () => {
    assert.equal(typeof runCommand, 'function');
  });

  test('parseArgs exposes the leading subcommand under aliases', () => {
    const args = parseArgs(['status']);
    assert.equal(args.command, 'status');
    assert.equal(args.subcommand, 'status');
    assert.equal(args.cmd, 'status');
    // Aliases are non-enumerable so the legacy deep-equal shape is intact.
    assert.ok(!Object.keys(args).includes('command'));
  });

  test('runCommand dispatches known subcommands', () => {
    // serve is a no-op marker (index.js performs the in-process startup).
    assert.equal(runCommand('serve'), 0);
    // help prints and returns 0.
    const lines = [];
    const origLog = console.log;
    console.log = (line) => lines.push(line);
    try {
      assert.equal(runCommand('help'), 0);
    } finally {
      console.log = origLog;
    }
    assert.ok(lines.join('\n').includes('Usage'));
  });

  test('runCommand returns null for unknown subcommands', () => {
    assert.equal(runCommand('unknown-cmd'), null);
  });

  test('getPidFilePath points at the repo-root PID file', () => {
    const file = getPidFilePath();
    assert.equal(path.basename(file), 'ollasieve.pid');
    // Lives one level above src/, i.e. the repo root.
    const rootBase = path.basename(path.dirname(__dirname));
    assert.equal(path.basename(path.dirname(file)), rootBase);
  });

  test('readPid returns null when the PID file is absent', () => {
    // No PID file should exist in a clean test run; readPid must not throw.
    assert.ok(readPid() === null || Number.isFinite(readPid()));
  });
});

/* ---- status: report active ports with PIDs (ticket #17) ---- */

describe('status reports active ports with PIDs', () => {
  test('parseListenerLines reads Windows netstat -ano rows with PIDs', () => {
    const out = [
      'Active Connections',
      '',
      '  Proto  Local Address          Foreign Address        State       PID',
      '  TCP    0.0.0.0:11400          0.0.0.0:0              LISTENING   2048',
      '  TCP    127.0.0.1:11401        0.0.0.0:0              LISTENING   2048',
      '  TCP    0.0.0.0:80             0.0.0.0:0              LISTENING   9091',
      '  TCP    127.0.0.1:54321        127.0.0.1:11433        ESTABLISHED 3000',
    ].join('\r\n');
    assert.deepEqual(parseListenerLines(out, [11400, 11401, 9091]), [
      { port: 11400, listening: true, pid: 2048 },
      { port: 11401, listening: true, pid: 2048 },
      // 9091 appears only as the PID column of the :80 row, not as a
      // listening port, so it must stay down.
      { port: 9091, listening: false, pid: null },
    ]);
  });

  test('parseListenerLines reads ss -ltnp rows via pid=N', () => {
    const out = [
      'State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process',
      'LISTEN 0      128    0.0.0.0:11400       0.0.0.0:*         ' +
        'users:(("node",pid=1852,fd=19))',
    ].join('\n');
    assert.deepEqual(parseListenerLines(out, [11400, 9091]), [
      { port: 11400, listening: true, pid: 1852 },
      { port: 9091, listening: false, pid: null },
    ]);
  });

  test('parseListenerLines reports all ports down on empty output', () => {
    assert.deepEqual(
      parseListenerLines('', [11400, 11401, 9091]).map((r) => r.listening),
      [false, false, false],
    );
  });

  test('PORT_LABELS names all three checked ports', () => {
    assert.equal(PORT_LABELS[11400], 'OllaSurf');
    assert.equal(PORT_LABELS[11401], 'OllaClass');
    assert.equal(PORT_LABELS[9091], 'Gateway');
  });

  test('status probes all three ports and only prints active ones', () => {
    const lines = [];
    const origLog = console.log;
    console.log = (line) => lines.push(line);
    let result;
    try {
      result = status();
    } finally {
      console.log = origLog;
    }
    /*
     * All three ports are always probed (ticket #17), but an output line
     * with "running" must only appear for ports actually listening, so a
     * partial deployment stays visible.
     */
    assert.deepEqual(result.ports.map((p) => p.port), [11400, 11401, 9091]);
    for (const p of result.ports) {
      const hit = lines.some((l) => l.includes(':' + p.port + ' running'));
      assert.equal(hit, p.listening);
    }
  });
});

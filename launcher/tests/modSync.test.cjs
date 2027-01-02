'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { cleanupStaleHudDuplicates } = require('../dist-electron/electron/services/modSync.js');

function makeTempUserDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nohesi-hud-cleanup-'));
  const layoutsDir = path.join(dir, 'settings', 'ui_apps', 'layouts', 'default');
  fs.mkdirSync(layoutsDir, { recursive: true });
  return { dir, layoutsDir };
}

function writeJson(filePath, data, withBom = false) {
  const content = (withBom ? '\uFEFF' : '') + JSON.stringify(data, null, 2) + '\n';
  fs.writeFileSync(filePath, content, 'utf-8');
}

test('cleanupStaleHudDuplicates strips stale NoHesi apps from mixed freeroam.uilayout.json while preserving vanilla apps', () => {
  const { dir, layoutsDir } = makeTempUserDir();
  try {
    const freeroamPath = path.join(layoutsDir, 'freeroam.uilayout.json');
    const original = {
      version: 0.75,
      title: 'Freeroam',
      type: 'freeroam',
      apps: [
        { appName: 'tacho2', placement: { bottom: '10px', right: '10px' } },
        { appName: 'damageApp', placement: { top: '10px', left: '10px' } },
        { appName: 'forcedInduction', placement: { bottom: '10px', right: '260px' } },
        { appName: 'simplePowertrainControl', placement: { bottom: '180px', right: '10px' } },
        { appName: 'navigation', placement: { bottom: '10px', left: '10px' } },
        { appName: 'noHesiHud', appVersion: 8, placement: { top: '100px' } },
        { appName: 'noHesiSpeedo', appVersion: 7, placement: { bottom: '20px' } },
        { appName: 'noHesiTelemetry', appVersion: 2, placement: { top: '14px' } },
      ],
    };
    writeJson(freeroamPath, original, true);

    const result = cleanupStaleHudDuplicates(dir);
    assert.equal(result.cleaned, true);
    assert.deepEqual(result.removed, ['noHesiHud', 'noHesiSpeedo', 'noHesiTelemetry']);

    const rawAfter = fs.readFileSync(freeroamPath, 'utf-8');
    assert.equal(rawAfter.startsWith('\uFEFF'), false, 'Cleaned layout should be written UTF-8 without BOM');

    const parsed = JSON.parse(rawAfter);
    assert.equal(parsed.version, 0.75);
    assert.equal(parsed.title, 'Freeroam');
    assert.equal(parsed.type, 'freeroam');
    assert.deepEqual(
      parsed.apps.map((a) => a.appName),
      ['tacho2', 'damageApp', 'forcedInduction', 'simplePowertrainControl', 'navigation']
    );

    // Idempotent second run
    const second = cleanupStaleHudDuplicates(dir);
    assert.equal(second.cleaned, false);
    assert.deepEqual(second.removed, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cleanupStaleHudDuplicates also cleans multiplayer.uilayout.json and beammp.uilayout.json without touching nohesi layouts', () => {
  const { dir, layoutsDir } = makeTempUserDir();
  try {
    const mpPath = path.join(layoutsDir, 'multiplayer.uilayout.json');
    const beammpPath = path.join(layoutsDir, 'beammp.uilayout.json');
    const nohesiPath = path.join(layoutsDir, 'nohesi.uilayout.json');

    writeJson(mpPath, {
      type: 'multiplayer',
      apps: [{ appName: 'tacho2' }, { appName: 'noHesiSpeedo' }],
    });
    writeJson(beammpPath, {
      type: 'beammp',
      apps: [{ appName: 'damageApp' }, { appName: 'multiplayerchat' }, { appName: 'noHesiHud' }],
    });
    writeJson(nohesiPath, {
      type: 'nohesi',
      apps: [{ appName: 'noHesiHud' }, { appName: 'noHesiSpeedo' }, { appName: 'navigation' }],
    });

    const result = cleanupStaleHudDuplicates(dir);
    assert.equal(result.cleaned, true);
    assert.deepEqual(result.removed, ['noHesiSpeedo', 'noHesiHud']);

    assert.deepEqual(
      JSON.parse(fs.readFileSync(mpPath, 'utf-8')).apps.map((a) => a.appName),
      ['tacho2']
    );
    assert.deepEqual(
      JSON.parse(fs.readFileSync(beammpPath, 'utf-8')).apps.map((a) => a.appName),
      ['damageApp', 'multiplayerchat']
    );
    assert.deepEqual(
      JSON.parse(fs.readFileSync(nohesiPath, 'utf-8')).apps.map((a) => a.appName),
      ['noHesiHud', 'noHesiSpeedo', 'navigation']
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cleanupStaleHudDuplicates leaves pure-vanilla and NoHesi-only freeroam layouts untouched', () => {
  const { dir, layoutsDir } = makeTempUserDir();
  try {
    const freeroamPath = path.join(layoutsDir, 'freeroam.uilayout.json');
    const beammpPath = path.join(layoutsDir, 'beammp.uilayout.json');

    const pureVanilla = {
      type: 'freeroam',
      apps: [{ appName: 'tacho2' }, { appName: 'damageApp' }, { appName: 'navigation' }],
    };
    const pureNoHesi = {
      type: 'beammp',
      apps: [{ appName: 'noHesiHud' }, { appName: 'noHesiSpeedo' }, { appName: 'navigation' }],
    };
    writeJson(freeroamPath, pureVanilla);
    writeJson(beammpPath, pureNoHesi);

    const result = cleanupStaleHudDuplicates(dir);
    assert.equal(result.cleaned, false);
    assert.deepEqual(result.removed, []);

    assert.deepEqual(JSON.parse(fs.readFileSync(freeroamPath, 'utf-8')), pureVanilla);
    assert.deepEqual(JSON.parse(fs.readFileSync(beammpPath, 'utf-8')), pureNoHesi);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cleanupStaleHudDuplicates does not throw on missing directories, invalid JSON, or malformed schemas', () => {
  // Missing / empty user dir
  assert.deepEqual(cleanupStaleHudDuplicates(''), { cleaned: false, removed: [] });
  assert.deepEqual(cleanupStaleHudDuplicates(path.join(os.tmpdir(), 'does-not-exist-nohesi-xyz')), {
    cleaned: false,
    removed: [],
  });

  const { dir, layoutsDir } = makeTempUserDir();
  try {
    const freeroamPath = path.join(layoutsDir, 'freeroam.uilayout.json');
    const mpPath = path.join(layoutsDir, 'multiplayer.uilayout.json');
    const beammpPath = path.join(layoutsDir, 'beammp.uilayout.json');

    const invalidContent = '{ not valid json !!!';
    fs.writeFileSync(freeroamPath, invalidContent, 'utf-8');
    writeJson(mpPath, { type: 'multiplayer', apps: 'not-an-array' });
    writeJson(beammpPath, ['unexpected', 'array']);

    const result = cleanupStaleHudDuplicates(dir);
    assert.equal(result.cleaned, false);
    assert.deepEqual(result.removed, []);

    // Corrupt file was left completely untouched
    assert.equal(fs.readFileSync(freeroamPath, 'utf-8'), invalidContent);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

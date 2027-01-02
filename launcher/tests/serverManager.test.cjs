'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  ConfigStore,
  DEFAULT_NOHESI_SETTINGS,
  DEFAULT_SERVER_CONFIG,
  createDefaultConfig,
} = require('../dist-electron/electron/store.js');
const { generateServerConfigToml } = require('../dist-electron/electron/services/serverManager.js');

function extractMaxCars(toml) {
  const match = toml.match(/^MaxCars\s*=\s*(\d+)\s*$/m);
  assert.ok(match, `Expected MaxCars line in TOML:\n${toml}`);
  return Number(match[1]);
}

function makeServerCfg(overrides = {}) {
  return {
    ...DEFAULT_SERVER_CONFIG,
    ...overrides,
  };
}

function makeNoHesiSettings(overrides = {}) {
  return {
    ...DEFAULT_NOHESI_SETTINGS,
    ...overrides,
  };
}

test('DEFAULT_SERVER_CONFIG.maxCars defaults to 24 for shared traffic headroom', () => {
  assert.equal(DEFAULT_SERVER_CONFIG.maxCars, 24);
  assert.equal(createDefaultConfig().serverConfig.maxCars, 24);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nohesi-store-test-'));
  try {
    const store = new ConfigStore(path.join(tmpDir, 'config.json'));
    assert.equal(store.get().serverConfig.maxCars, 24);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('generateServerConfigToml applies automatic MaxCars headroom when trafficCount=12 and cfg.maxCars is low', () => {
  const toml4 = generateServerConfigToml(
    makeServerCfg({ maxCars: 4 }),
    makeNoHesiSettings({ trafficCount: 12 })
  );
  assert.equal(extractMaxCars(toml4), 16);

  const toml8 = generateServerConfigToml(
    makeServerCfg({ maxCars: 8 }),
    makeNoHesiSettings({ trafficCount: 12 })
  );
  assert.equal(extractMaxCars(toml8), 16);
});

test('generateServerConfigToml caps MP shared traffic headroom at 16 + 4 = 20 when trafficCount=18 and cfg.maxCars is low', () => {
  const toml4 = generateServerConfigToml(
    makeServerCfg({ maxCars: 4 }),
    makeNoHesiSettings({ trafficCount: 18 })
  );
  assert.equal(extractMaxCars(toml4), 20);

  const toml8 = generateServerConfigToml(
    makeServerCfg({ maxCars: 8 }),
    makeNoHesiSettings({ trafficCount: 18 })
  );
  assert.equal(extractMaxCars(toml8), 20);
});

test('generateServerConfigToml enforces minimum 16 when trafficCount > 0 and scales smoothly between 13..16', () => {
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 4 }),
        makeNoHesiSettings({ trafficCount: 6 })
      )
    ),
    16
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 4 }),
        makeNoHesiSettings({ trafficCount: 14 })
      )
    ),
    18
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 4 }),
        makeNoHesiSettings({ trafficCount: 16 })
      )
    ),
    20
  );
});

test('generateServerConfigToml preserves higher user maxCars, respects clamp [1, 200], and does not force floor when trafficCount=0', () => {
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 24 }),
        makeNoHesiSettings({ trafficCount: 12 })
      )
    ),
    24
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 32 }),
        makeNoHesiSettings({ trafficCount: 18 })
      )
    ),
    32
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 999 }),
        makeNoHesiSettings({ trafficCount: 12 })
      )
    ),
    200
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 4 }),
        makeNoHesiSettings({ trafficCount: 0 })
      )
    ),
    4
  );
  assert.equal(
    extractMaxCars(
      generateServerConfigToml(
        makeServerCfg({ maxCars: 2 }),
        makeNoHesiSettings({ trafficCount: 0 })
      )
    ),
    2
  );
});

test('generateServerConfigToml is deterministic for identical inputs', () => {
  const cfg = makeServerCfg({ maxCars: 8, name: 'NoHesi Determinism' });
  const settings = makeNoHesiSettings({ trafficCount: 15 });
  const a = generateServerConfigToml(cfg, settings);
  const b = generateServerConfigToml(cfg, settings);
  assert.equal(a, b);
  assert.equal(extractMaxCars(a), 19);
});
